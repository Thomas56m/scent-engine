#!/usr/bin/env python3
"""
ETL de Scent Engine: CSV de Kaggle (Fragrantica) -> JSON de vectores dispersos.

Pasos:
  1. Lee el CSV detectando codificación y separador.
  2. Minimiza datos: conserva solo una lista blanca de columnas. Todo lo demás
     (descripciones editoriales, reseñas, URLs de fotos o de la ficha, perfumistas)
     se descarta antes de cualquier procesamiento.
  3. Limpia texto (HTML, URLs, espacios), normaliza género, rating y votos.
  4. Filtra perfumes con menos de --min-votes votos (30 por defecto).
  5. Construye un vector por perfume con ponderación piramidal
     (salida < corazón < fondo) más los acordes principales, y lo normaliza (L2).
  6. Calcula la popularidad amortiguada: ln(1 + votos) / ln(1 + votos_max).
  7. Exporta web/public/data/perfumes_db.json en formato disperso (índices + pesos).

Uso:
  python build_dataset.py --input raw_data/fra_cleaned.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction import DictVectorizer
from sklearn.preprocessing import normalize

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_RAW_DIR = SCRIPT_DIR / "raw_data"
DEFAULT_OUTPUT = SCRIPT_DIR.parent / "web" / "public" / "data" / "perfumes_db.json"

SCHEMA_VERSION = 1
LICENSE = "CC BY-NC-SA 4.0"
SOURCE = "Fragrantica.com Fragrance Dataset (Kaggle)"

# Pesos de la pirámide olfativa. Las notas de fondo duran más en la piel y
# definen el carácter del perfume, por eso pesan más que las de salida.
PYRAMID_WEIGHTS = {"top": 0.6, "heart": 1.0, "base": 1.4}
# Peso de los acordes principales; decae según su posición (mainaccord1 > mainaccord5).
ACCORD_WEIGHT = 0.8
ACCORD_DECAY = 0.1
WEIGHT_DECIMALS = 4

# Lista blanca: nombre canónico -> alias posibles (ya normalizados a snake_case).
COLUMN_ALIASES: dict[str, tuple[str, ...]] = {
    "name": ("perfume", "name", "perfume_name", "title", "fragrance"),
    "brand": ("brand", "designer", "house", "brand_name"),
    "year": ("year", "launch_year", "release_year"),
    "gender": ("gender", "for_gender", "sex"),
    "rating": ("rating_value", "rating", "score", "avg_rating"),
    "votes": ("rating_count", "votes", "num_votes", "rating_votes", "vote_count"),
    "top": ("top", "top_notes", "top_note"),
    "heart": ("middle", "middle_notes", "heart", "heart_notes", "middle_note"),
    "base": ("base", "base_notes", "base_note"),
    "accords": ("main_accords", "accords", "mainaccords"),
}
ACCORD_COLUMN_RE = re.compile(r"^main_?accord_?\d+$")

URL_RE = re.compile(r"(https?://|www\.)\S+", re.IGNORECASE)
HTML_TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")
NOTE_SPLIT_RE = re.compile(r"[,;|/]")
INVALID_NOTES = {"", "unknown", "nan", "none", "null", "n/a", "-"}

GENDER_MAP = {
    "women": "women", "woman": "women", "female": "women", "mujer": "women", "for women": "women",
    "men": "men", "man": "men", "male": "men", "hombre": "men", "for men": "men",
    "unisex": "unisex", "women and men": "unisex", "for women and men": "unisex",
}


def snake(col: str) -> str:
    col = unicodedata.normalize("NFKD", str(col)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", col.strip().lower()).strip("_")


def read_csv(path: Path) -> pd.DataFrame:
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
        raise SystemExit(
            f"Faltan columnas obligatorias {missing}. Columnas encontradas: {list(df.columns)}"
        )
    if not any(k in picked for k in ("top", "heart", "base", "accords")) and not accord_cols:
        raise SystemExit("El CSV no tiene columnas de notas (top/middle/base) ni de acordes.")

    keep = list(picked.values()) + accord_cols
    dropped = [c for c in df.columns if c not in keep]
    out = df[keep].rename(columns={v: k for k, v in picked.items()})
    if accord_cols:
        out = out.rename(columns={c: f"accord_{i}" for i, c in enumerate(accord_cols)})
    return out, dropped


def clean_text(value: object) -> str:
    text = "" if value is None else str(value)
    text = HTML_TAG_RE.sub(" ", text)
    text = URL_RE.sub(" ", text)
    return WS_RE.sub(" ", text).strip()


def pretty_name(value: str) -> str:
    """Fragrantica usa slugs ('angels-share'); se convierten a 'Angels Share'."""
    value = clean_text(value)
    if value and " " not in value and "-" in value:
        value = value.replace("-", " ")
    return value.title() if value.islower() else value


def parse_number(value: object) -> float | None:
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


def parse_votes(value: object) -> int:
    text = re.sub(r"[^0-9]", "", clean_text(value))
    return int(text) if text else 0


def parse_notes(value: object) -> list[str]:
    seen: dict[str, None] = {}
    for raw in NOTE_SPLIT_RE.split(clean_text(value).lower()):
        note = WS_RE.sub(" ", raw).strip(" .'\"")
        if note not in INVALID_NOTES and len(note) <= 60:
            seen.setdefault(note, None)
    return list(seen)


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def build_features(row: pd.Series, accord_cols: list[str]) -> dict[str, float]:
    features: dict[str, float] = {}

    def put(key: str, weight: float) -> None:
        # Si una nota aparece en varios niveles se queda con el peso mayor.
        features[key] = max(features.get(key, 0.0), weight)

    for tier, weight in PYRAMID_WEIGHTS.items():
        if tier in row.index:
            for note in parse_notes(row[tier]):
                put(f"n:{note}", weight)

    accords: list[str] = []
    for col in accord_cols:
        accords.extend(parse_notes(row[col]))
    if "accords" in row.index:
        accords.extend(parse_notes(row["accords"]))
    for rank, accord in enumerate(dict.fromkeys(accords)):
        put(f"a:{accord}", ACCORD_WEIGHT * max(0.2, 1.0 - ACCORD_DECAY * rank))
    return features


def run(input_path: Path, output_path: Path, min_votes: int) -> None:
    raw = read_csv(input_path)
    print(f"[1/6] Leídas {len(raw):,} filas y {raw.shape[1]} columnas de {input_path.name}")

    df, dropped = select_columns(raw)
    print(f"[2/6] Columnas descartadas por minimización ({len(dropped)}): {', '.join(dropped) or '-'}")

    df["name"] = df["name"].map(pretty_name)
    df["brand"] = df["brand"].map(pretty_name)
    df["votes"] = df["votes"].map(parse_votes)
    df["rating"] = df["rating"].map(parse_number) if "rating" in df else None
    df["year"] = df["year"].map(parse_number) if "year" in df else None
    df["gender"] = (
        df["gender"].map(lambda g: GENDER_MAP.get(clean_text(g).lower())) if "gender" in df else None
    )
    df = df[(df["name"] != "") & (df["brand"] != "")]

    before = len(df)
    df = df[df["votes"] >= min_votes]
    print(f"[3/6] Filtro de confianza (>= {min_votes} votos): {before:,} -> {len(df):,}")

    df = (
        df.sort_values("votes", ascending=False)
        .assign(_key=lambda d: d["brand"].str.lower() + "|" + d["name"].str.lower())
        .drop_duplicates("_key")
        .drop(columns="_key")
        .reset_index(drop=True)
    )

    accord_cols = [c for c in df.columns if c.startswith("accord_")]
    feature_dicts = [build_features(row, accord_cols) for _, row in df.iterrows()]
    has_features = np.array([bool(f) for f in feature_dicts])
    df = df[has_features].reset_index(drop=True)
    feature_dicts = [f for f in feature_dicts if f]
    if df.empty:
        raise SystemExit("No quedó ningún perfume tras la limpieza. Revisa --min-votes y las columnas.")

    vectorizer = DictVectorizer(sparse=True, sort=True)
    matrix = normalize(vectorizer.fit_transform(feature_dicts), norm="l2", axis=1).tocsr()
    vocab = vectorizer.get_feature_names_out().tolist()
    print(f"[4/6] Matriz {matrix.shape[0]:,} x {matrix.shape[1]:,} con {matrix.nnz:,} valores no nulos")

    max_log = math.log1p(int(df["votes"].max()))
    used_ids: set[str] = set()
    perfumes = []
    for idx, row in df.iterrows():
        base_id = slugify(f"{row['brand']}-{row['name']}") or f"perfume-{idx}"
        pid, n = base_id, 2
        while pid in used_ids:
            pid, n = f"{base_id}-{n}", n + 1
        used_ids.add(pid)

        start, end = matrix.indptr[idx], matrix.indptr[idx + 1]
        year = row.get("year")
        rating = row.get("rating")
        perfumes.append({
            "id": pid,
            "name": row["name"],
            "brand": row["brand"],
            "year": int(year) if year is not None and not pd.isna(year) and 1700 <= year <= 2100 else None,
            "gender": row.get("gender") if isinstance(row.get("gender"), str) else None,
            "rating": round(float(rating), 2) if rating is not None and not pd.isna(rating) and 0 <= rating <= 5 else None,
            "votes": int(row["votes"]),
            "pop": round(math.log1p(int(row["votes"])) / max_log, WEIGHT_DECIMALS) if max_log > 0 else 0.0,
            "v": {
                "i": matrix.indices[start:end].tolist(),
                "w": np.round(matrix.data[start:end], WEIGHT_DECIMALS).tolist(),
            },
        })
    print("[5/6] Popularidad amortiguada calculada con ln(1 + votos)")

    db = {
        "version": SCHEMA_VERSION,
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "license": LICENSE,
        "source": SOURCE,
        "weights": {**PYRAMID_WEIGHTS, "accord": ACCORD_WEIGHT},
        "vocab": vocab,
        "perfumes": perfumes,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8") as fh:
        json.dump(db, fh, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    size_mb = output_path.stat().st_size / 1_048_576
    print(f"[6/6] Exportados {len(perfumes):,} perfumes a {output_path} ({size_mb:.2f} MB)")
    if size_mb > 25:
        print("AVISO: Cloudflare Pages no sirve archivos de más de 25 MB. Sube --min-votes.", file=sys.stderr)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--input", type=Path, help="CSV de Kaggle (por defecto: primer .csv en raw_data/)")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="Ruta del JSON de salida")
    parser.add_argument("--min-votes", type=int, default=30, help="Votos mínimos para incluir un perfume")
    args = parser.parse_args()

    input_path = args.input
    if input_path is None:
        candidates = sorted(DEFAULT_RAW_DIR.glob("*.csv"))
        if not candidates:
            raise SystemExit(f"No hay archivos .csv en {DEFAULT_RAW_DIR}. Descarga el dataset de Kaggle ahí.")
        input_path = candidates[0]
    if not input_path.is_file():
        raise SystemExit(f"No existe el archivo {input_path}")
    run(input_path, args.output, args.min_votes)


if __name__ == "__main__":
    main()
