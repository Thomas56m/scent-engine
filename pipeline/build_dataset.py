#!/usr/bin/env python3
"""
ETL de Scent Engine: dataset de perfumes (Parquet/JSONL/CSV) -> JSON compacto de vectores dispersos.

Fuente por defecto: Hugging Face `junyeong-nero/perfume-dataset` (registros de Parfumo publicados
por TidyTuesday 2024-12-10). `--download` lo descarga en raw_data/ fijado a un commit concreto del
repositorio y verifica su SHA-256, así el resultado es reproducible.

Pasos:
  1. Lee el archivo (Parquet, JSONL o CSV con separador y codificación autodetectados).
  2. Minimiza datos: conserva solo una lista blanca de columnas. Reseñas, descripciones editoriales,
     URLs (de fichas o imágenes), perfumistas y metadatos del crawler se descartan antes de procesar.
  3. Limpia texto (HTML, URLs, espacios) y normaliza año, rating y votos.
  4. Filtra perfumes con menos de --min-votes votos (30 por defecto) y quita duplicados exactos.
  5. Construye un vector disperso por perfume con ponderación piramidal (salida < corazón < fondo)
     más los acordes principales, usando DictVectorizer de scikit-learn.
  6. Añade los suplementos curados de data/supplements.json (lanzamientos que el dataset no trae o
     que descarta por no tener votos). Salen sin calificación ni votos y marcados como
     «suplemento curado» (ver supplements.py).
  7. Exporta web/public/data/perfumes_db.json en formato compacto (esquema v3):
       - "brands" y "concentrations": diccionarios; cada perfume guarda índices a ellos.
       - "perfumes": tuplas [id, nombre, marca, concentración, año, rating, votos, índices, pesos].
       - Pesos enteros (peso x 100). El navegador los normaliza (L2) al validar el archivo,
         y calcula ahí la popularidad amortiguada ln(1 + votos) / ln(1 + votos_max).
       - "supplements": IDs de los suplementos curados y su rótulo de origen.

Uso:
  python build_dataset.py --download
  python build_dataset.py --input raw_data/otro.csv --min-votes 50 --max-mb 2.5
  python build_dataset.py --no-supplements
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import re
import sys
import unicodedata
from collections.abc import Iterable
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import requests
from sklearn.feature_extraction import DictVectorizer

from supplements import ORIGIN_LABEL, Supplement, SupplementError, load_supplements

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_RAW_DIR = SCRIPT_DIR / "raw_data"
DEFAULT_OUTPUT = SCRIPT_DIR.parent / "web" / "public" / "data" / "perfumes_db.json"
DEFAULT_SUPPLEMENTS = SCRIPT_DIR / "data" / "supplements.json"

# Origen fijado: repositorio, commit y checksum verificados el 2026-12-01.
HF_REPO = "junyeong-nero/perfume-dataset"
HF_REVISION = "14608b0610099eda9166c4477141f1e6cba0891f"
HF_FILE = "data.parquet"
HF_SHA256 = "bc7f91d13582deda241977a31eaeedbf7dba85cd1e91dc39bd6b62e0f1151af6"
RAW_FILENAME = "parfumo_perfume_dataset.parquet"
MAX_DOWNLOAD_BYTES = 200_000_000

SCHEMA_VERSION = 3
LICENSE = "CC BY-NC-SA 4.0"
SOURCE = "Parfumo vía TidyTuesday 2024-12-10 (Hugging Face: junyeong-nero/perfume-dataset)"
SOURCE_URL = "https://huggingface.co/datasets/junyeong-nero/perfume-dataset"
RATING_SCALE = 10  # Parfumo califica de 0 a 10

# Pesos de la pirámide olfativa. Las notas de fondo duran más en la piel y
# definen el carácter del perfume, por eso pesan más que las de salida.
PYRAMID_WEIGHTS = {"top": 0.6, "heart": 1.0, "base": 1.4}
# Notas sin capa conocida (suplementos con «otherNotes» y fragancias personalizadas en la web).
# Su peso no coincide con ninguna capa, así que la interfaz no las coloca en la pirámide.
UNTIERED_NOTE_WEIGHT = 0.9
SUPPLEMENTS_NOTE = ("Lanzamientos añadidos a mano a partir de fichas públicas (fabricante, Parfumo y otras), "
                    "solo con notas y acordes: sin calificación ni votos de Parfumo.")
# Peso de los acordes principales; decae según su posición (1.º acorde > 5.º acorde).
ACCORD_WEIGHT = 0.8
ACCORD_DECAY = 0.1
ACCORD_FLOOR = 0.2
# Los pesos se exportan como enteros (peso x WEIGHT_SCALE) para reducir el tamaño del JSON.
WEIGHT_SCALE = 100

# Lista blanca: nombre canónico -> alias posibles (ya normalizados a snake_case).
COLUMN_ALIASES: dict[str, tuple[str, ...]] = {
    "name": ("perfume_name", "perfume", "name", "title", "fragrance"),
    "brand": ("brand_name", "brand", "designer", "house"),
    "year": ("release_year", "year", "launch_year"),
    "concentration": ("concentration", "perfume_type"),
    "rating": ("rating_value", "rating", "score", "avg_rating"),
    "votes": ("rating_count", "review_count", "votes", "num_votes", "vote_count"),
    "top": ("top_notes", "top", "top_note"),
    "heart": ("middle_notes", "middle", "heart_notes", "heart", "middle_note"),
    "base": ("base_notes", "base", "base_note"),
    "accords": ("main_accords", "accords", "mainaccords"),
}
ACCORD_COLUMN_RE = re.compile(r"^main_?accord_?\d+$")

URL_RE = re.compile(r"(https?://|www\.)\S+", re.IGNORECASE)
HTML_TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")
NOTE_SPLIT_RE = re.compile(r"[,;|]")
INVALID_TOKENS = {"", "unknown", "nan", "none", "null", "n/a", "-", "[]"}


def download_dataset(dest_dir: Path) -> Path:
    """Descarga el Parquet fijado por commit y verifica su SHA-256 antes de aceptarlo."""
    dest = dest_dir / RAW_FILENAME
    if dest.is_file() and hashlib.sha256(dest.read_bytes()).hexdigest() == HF_SHA256:
        print(f"[0/6] {dest.name} ya existe y su SHA-256 coincide; no se descarga de nuevo")
        return dest

    url = f"https://huggingface.co/datasets/{HF_REPO}/resolve/{HF_REVISION}/{HF_FILE}"
    print(f"[0/6] Descargando {url}")
    dest_dir.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".part")
    digest = hashlib.sha256()
    size = 0
    with requests.get(url, stream=True, timeout=(10, 120)) as resp:
        resp.raise_for_status()
        with tmp.open("wb") as fh:
            for chunk in resp.iter_content(chunk_size=1 << 20):
                size += len(chunk)
                if size > MAX_DOWNLOAD_BYTES:
                    tmp.unlink(missing_ok=True)
                    raise SystemExit("La descarga supera el tamaño máximo esperado; se aborta.")
                digest.update(chunk)
                fh.write(chunk)
    if digest.hexdigest() != HF_SHA256:
        tmp.unlink(missing_ok=True)
        raise SystemExit(f"SHA-256 inesperado ({digest.hexdigest()}); el archivo remoto cambió o está corrupto.")
    tmp.replace(dest)
    print(f"      {size / 1_000_000:.1f} MB descargados y verificados")
    return dest


def snake(col: str) -> str:
    col = unicodedata.normalize("NFKD", str(col)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", col.strip().lower()).strip("_")


def read_input(path: Path) -> pd.DataFrame:
    suffix = path.suffix.lower()
    if suffix == ".parquet":
        return pd.read_parquet(path)
    if suffix in {".jsonl", ".ndjson"}:
        return pd.read_json(path, lines=True)
    last_error: Exception | None = None
    for encoding in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            with path.open("r", encoding=encoding, newline="") as fh:
                sample = fh.read(64_000)
            try:
                sep = csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter
            except csv.Error:
                sep = ","
            return pd.read_csv(path, sep=sep, encoding=encoding, dtype=str, keep_default_na=False)
        except (UnicodeDecodeError, pd.errors.ParserError) as exc:
            last_error = exc
    raise RuntimeError(f"No se pudo leer {path}: {last_error}")


def select_columns(df: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    """Aplica la lista blanca y devuelve (df_minimizado, columnas_descartadas)."""
    df = df.rename(columns={c: snake(c) for c in df.columns})
    picked: dict[str, str] = {}
    for canonical, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in df.columns:
                picked[canonical] = alias
                break

    accord_cols = sorted(
        (c for c in df.columns if ACCORD_COLUMN_RE.match(c)),
        key=lambda c: int(re.sub(r"\D", "", c)),
    )
    missing = [c for c in ("name", "brand", "votes") if c not in picked]
    if missing:
        raise SystemExit(f"Faltan columnas obligatorias {missing}. Columnas encontradas: {list(df.columns)}")
    if not any(k in picked for k in ("top", "heart", "base", "accords")) and not accord_cols:
        raise SystemExit("El archivo no tiene columnas de notas (top/middle/base) ni de acordes.")

    keep = list(picked.values()) + accord_cols
    dropped = [c for c in df.columns if c not in keep]
    out = df[keep].rename(columns={v: k for k, v in picked.items()})
    out = out.rename(columns={c: f"accord_{i}" for i, c in enumerate(accord_cols)})
    for col in COLUMN_ALIASES:
        if col not in out.columns:
            out[col] = None
    return out, dropped


def is_missing(value: object) -> bool:
    if value is None:
        return True
    if isinstance(value, float) and math.isnan(value):
        return True
    return False


def clean_text(value: object) -> str:
    if is_missing(value):
        return ""
    text = HTML_TAG_RE.sub(" ", str(value))
    text = URL_RE.sub(" ", text)
    text = WS_RE.sub(" ", text).strip()
    return "" if text.lower() in INVALID_TOKENS else text


def pretty_name(value: object) -> str:
    """Convierte slugs ('angels-share') y nombres en minúsculas a 'Angels Share'."""
    text = clean_text(value)
    if text and " " not in text and "-" in text:
        text = text.replace("-", " ")
    return text.title() if text.islower() else text


TRAILING_YEAR_RE = re.compile(r"\s+(1[7-9]\d\d|20\d\d)$")


def strip_suffix(text: str, suffix: str) -> str:
    if suffix and text.lower().endswith(" " + suffix.lower()) and len(text) > len(suffix) + 1:
        return text[: -len(suffix)].rstrip(" -")
    return text


def clean_perfume_name(name: str, brand: str, concentration: str) -> str:
    """Parfumo concatena a veces 'Nombre Marca Año Concentración'; se deja solo el nombre."""
    name = strip_suffix(name, concentration)
    name = TRAILING_YEAR_RE.sub("", name)
    return strip_suffix(name, brand)


def parse_number(value: object) -> float | None:
    if isinstance(value, (int, float, np.integer, np.floating)):
        number = float(value)
        return number if math.isfinite(number) else None
    text = clean_text(value).replace(" ", "")
    if not text:
        return None
    if "," in text and "." not in text:
        text = text.replace(",", ".")  # decimal europeo: 3,93
    text = re.sub(r"[^0-9.\-]", "", text.replace(",", ""))
    try:
        number = float(text)
    except ValueError:
        return None
    return number if math.isfinite(number) else None


def parse_tokens(value: object) -> list[str]:
    """Acepta listas/arrays (Parquet) o texto separado por comas (CSV). Devuelve tokens únicos."""
    if is_missing(value):
        return []
    raw: Iterable[object]
    if isinstance(value, (list, tuple, np.ndarray)):
        raw = value
    else:
        text = clean_text(value).strip("[]")
        raw = NOTE_SPLIT_RE.split(text)
    seen: dict[str, None] = {}
    for item in raw:
        token = WS_RE.sub(" ", clean_text(item).lower()).strip(" .'\"")
        if token not in INVALID_TOKENS and len(token) <= 60:
            seen.setdefault(token, None)
    return list(seen)


def stable_id(*parts: object) -> str:
    """ID corto y estable (base36 de 40 bits de SHA-1), usado como clave en localStorage."""
    key = "|".join(clean_text(p).lower() for p in parts)
    number = int.from_bytes(hashlib.sha1(key.encode()).digest()[:5], "big")
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    out = ""
    while True:
        number, rem = divmod(number, 36)
        out = digits[rem] + out
        if number == 0:
            return out


def build_features(row: pd.Series, accord_cols: list[str]) -> dict[str, float]:
    features: dict[str, float] = {}

    def put(key: str, weight: float) -> None:
        # Si una nota aparece en varios niveles se queda con el peso mayor.
        features[key] = max(features.get(key, 0.0), weight)

    for tier, weight in PYRAMID_WEIGHTS.items():
        for note in parse_tokens(row[tier]):
            put(f"n:{note}", weight)
    for note in parse_tokens(row.get("other")):
        put(f"n:{note}", UNTIERED_NOTE_WEIGHT)

    accords: list[str] = []
    for col in accord_cols:
        accords.extend(parse_tokens(row[col]))
    accords.extend(parse_tokens(row["accords"]))
    for rank, accord in enumerate(dict.fromkeys(accords)):
        put(f"a:{accord}", ACCORD_WEIGHT * max(ACCORD_FLOOR, 1.0 - ACCORD_DECAY * rank))
    return features


def supplement_rows(supplements: list[Supplement], catalog: pd.DataFrame) -> pd.DataFrame:
    """Convierte los suplementos en filas del mismo formato. Falla si alguno ya está en el catálogo."""
    existing = set(
        catalog["brand"].str.lower() + "|" + catalog["name"].str.lower() + "|"
        + catalog["year"].map(lambda y: "" if y is None or pd.isna(y) else str(int(y)))
    )
    rows = []
    for sup in supplements:
        key = f"{sup.brand.lower()}|{sup.name.lower()}|{'' if sup.year is None else sup.year}"
        if key in existing:
            raise SystemExit(f"El suplemento «{sup.brand} {sup.name}» ya está en el catálogo de Parfumo: "
                             "quítalo de data/supplements.json.")
        rows.append({
            "name": sup.name,
            "brand": sup.brand,
            "concentration": sup.concentration or "",
            "year": float(sup.year) if sup.year is not None else None,
            "rating": None,
            "votes": 0,
            "top": list(sup.notes["top"]),
            "heart": list(sup.notes["heart"]),
            "base": list(sup.notes["base"]),
            "other": list(sup.other_notes),
            "accords": list(sup.accords),
            "_supplement": True,
        })
    return pd.DataFrame(rows)


def run(input_path: Path, output_path: Path, min_votes: int, max_mb: float,
        supplements_path: Path | None = DEFAULT_SUPPLEMENTS) -> None:
    raw = read_input(input_path)
    print(f"[1/6] Leídas {len(raw):,} filas y {raw.shape[1]} columnas de {input_path.name}")

    df, dropped = select_columns(raw)
    del raw
    print(f"[2/6] Columnas descartadas por minimización ({len(dropped)}): {', '.join(dropped) or '-'}")

    df["name"] = df["name"].map(pretty_name)
    df["brand"] = df["brand"].map(pretty_name)
    df["concentration"] = df["concentration"].map(clean_text)
    df["name"] = [clean_perfume_name(n, b, c) for n, b, c in zip(df["name"], df["brand"], df["concentration"])]
    df["votes"] = df["votes"].map(parse_number).fillna(0).astype(int)
    df["rating"] = df["rating"].map(parse_number)
    df["year"] = df["year"].map(parse_number)
    df = df[(df["name"] != "") & (df["brand"] != "")]

    before = len(df)
    df = df[df["votes"] >= min_votes]
    print(f"[3/6] Filtro de confianza (>= {min_votes} votos): {before:,} -> {len(df):,}")

    # Un mismo nombre puede corresponder a relanzamientos de años distintos: solo se quitan
    # duplicados exactos (marca + nombre + año + concentración), conservando el más votado.
    df = (
        df.sort_values("votes", ascending=False)
        .assign(_key=lambda d: d["brand"].str.lower() + "|" + d["name"].str.lower() + "|"
                + d["year"].astype(str) + "|" + d["concentration"].str.lower())
        .drop_duplicates("_key")
        .drop(columns="_key")
        .reset_index(drop=True)
    )
    df["other"] = None
    df["_supplement"] = False

    if supplements_path is not None:
        try:
            supplements = load_supplements(supplements_path)
        except (OSError, SupplementError) as exc:
            raise SystemExit(f"Suplementos inválidos: {exc}") from exc
        if supplements:
            extra = supplement_rows(supplements, df)
            df = pd.concat([df, extra.reindex(columns=df.columns)], ignore_index=True)
        print(f"      + {len(supplements)} suplementos curados de {supplements_path.name}")

    accord_cols = [c for c in df.columns if c.startswith("accord_")]
    feature_dicts = [build_features(row, accord_cols) for _, row in df.iterrows()]
    keep = np.array([bool(f) for f in feature_dicts])
    df = df[keep].reset_index(drop=True)
    feature_dicts = [f for f in feature_dicts if f]
    if df.empty:
        raise SystemExit("No quedó ningún perfume tras la limpieza. Revisa --min-votes y las columnas.")

    vectorizer = DictVectorizer(sparse=True, sort=True)
    matrix = vectorizer.fit_transform(feature_dicts).tocsr()
    vocab = vectorizer.get_feature_names_out().tolist()
    n_notes = sum(1 for t in vocab if t.startswith("n:"))
    n_accords = len(vocab) - n_notes
    print(f"[4/6] Matriz {matrix.shape[0]:,} x {matrix.shape[1]:,} ({n_notes:,} notas, {n_accords} acordes), "
          f"{matrix.nnz:,} valores no nulos")

    brands = sorted(df["brand"].unique().tolist(), key=str.lower)
    brand_index = {b: i for i, b in enumerate(brands)}
    concentrations = sorted(c for c in df["concentration"].unique().tolist() if c)
    concentration_index = {c: i for i, c in enumerate(concentrations)}
    used_ids: set[str] = set()
    supplement_ids: list[str] = []
    perfumes: list[list[object]] = []
    for idx, row in df.iterrows():
        year = row["year"]
        year_out = int(year) if year is not None and not pd.isna(year) and 1700 <= year <= 2100 else None
        rating = row["rating"]
        rating_out = (round(float(rating), 1)
                      if rating is not None and not pd.isna(rating) and 0 <= rating <= RATING_SCALE else None)

        pid = stable_id(row["brand"], row["name"], year_out, row["concentration"])
        salt = 1
        while pid in used_ids:
            pid = stable_id(row["brand"], row["name"], year_out, row["concentration"], salt)
            salt += 1
        used_ids.add(pid)
        if row["_supplement"]:
            supplement_ids.append(pid)

        start, end = matrix.indptr[idx], matrix.indptr[idx + 1]
        weights = np.rint(matrix.data[start:end] * WEIGHT_SCALE).astype(int)
        perfumes.append([
            pid,
            row["name"],
            brand_index[row["brand"]],
            concentration_index.get(row["concentration"]),
            year_out,
            None if row["_supplement"] else rating_out,
            0 if row["_supplement"] else int(row["votes"]),
            matrix.indices[start:end].tolist(),
            weights.tolist(),
        ])
    print(f"[5/6] {len(perfumes):,} perfumes de {len(brands):,} marcas codificados como tuplas "
          f"({len(supplement_ids)} suplementos curados)")

    db = {
        "version": SCHEMA_VERSION,
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "license": LICENSE,
        "source": SOURCE,
        "sourceUrl": SOURCE_URL,
        "ratingScale": RATING_SCALE,
        "weightScale": WEIGHT_SCALE,
        "weights": {**PYRAMID_WEIGHTS, "accord": ACCORD_WEIGHT, "untiered": UNTIERED_NOTE_WEIGHT},
        "fields": ["id", "name", "brand", "concentration", "year", "rating", "votes", "i", "w"],
        "vocab": vocab,
        "brands": brands,
        "concentrations": concentrations,
        "perfumes": perfumes,
        "supplements": {"origin": ORIGIN_LABEL, "note": SUPPLEMENTS_NOTE, "ids": supplement_ids},
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8") as fh:
        json.dump(db, fh, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    size_mb = output_path.stat().st_size / 1_000_000
    print(f"[6/6] Exportado {output_path} ({size_mb:.2f} MB)")
    if size_mb > max_mb:
        output_path.unlink()
        raise SystemExit(f"El JSON pesa {size_mb:.2f} MB, por encima del límite de {max_mb} MB. "
                         "Sube --min-votes y vuelve a ejecutar.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--input", type=Path,
                        help="Archivo de entrada (por defecto: primer .parquet/.jsonl/.csv en raw_data/)")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="Ruta del JSON de salida")
    parser.add_argument("--min-votes", type=int, default=30, help="Votos mínimos para incluir un perfume")
    parser.add_argument("--max-mb", type=float, default=2.5, help="Tamaño máximo permitido del JSON (MB)")
    parser.add_argument("--supplements", type=Path, default=DEFAULT_SUPPLEMENTS,
                        help="JSON de suplementos curados (por defecto: data/supplements.json)")
    parser.add_argument("--no-supplements", action="store_true", help="No añade los suplementos curados")
    parser.add_argument("--download", action="store_true",
                        help=f"Descarga y verifica {HF_REPO}@{HF_REVISION[:7]} en raw_data/ antes de procesar")
    args = parser.parse_args()

    input_path = args.input
    if args.download and input_path is None:
        input_path = download_dataset(DEFAULT_RAW_DIR)
    if input_path is None:
        candidates = [p for ext in ("*.parquet", "*.jsonl", "*.csv") for p in sorted(DEFAULT_RAW_DIR.glob(ext))]
        if not candidates:
            raise SystemExit(f"No hay datos en {DEFAULT_RAW_DIR}. Revisa las instrucciones del README.")
        input_path = candidates[0]
    if not input_path.is_file():
        raise SystemExit(f"No existe el archivo {input_path}")
    run(input_path, args.output, args.min_votes, args.max_mb, None if args.no_supplements else args.supplements)


if __name__ == "__main__":
    main()
