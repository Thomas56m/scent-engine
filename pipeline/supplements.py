"""
Suplementos curados del catálogo: perfumes que el dataset de Parfumo no trae o descarta (lanzamientos
posteriores a la fecha del dataset, o fichas sin votos), añadidos a mano en data/supplements.json.

Reglas (Ley 1480 de 2011, información veraz):
  - Solo hechos verificables: marca, nombre, año, concentración, acordes y notas, con al menos una
    fuente pública por entrada. Nunca calificaciones ni votos: en el catálogo salen con rating nulo y
    0 votos, y la interfaz las rotula como «suplemento curado».
  - Las URLs de las fuentes se quedan en este archivo de entrada; no pasan a perfumes_db.json.
  - «segment» y «positioningTier» son overrides manuales opcionales de la clasificación por casa
    (houses.py). El posicionamiento es orientativo: nunca un precio.

El validador es estricto a propósito: rechaza claves desconocidas, tipos incorrectos, acordes fuera
del vocabulario estándar, duplicados y fuentes que no sean https. Si algo falla, el build se detiene.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

FORMAT_VERSION = 1
ORIGIN_LABEL = "suplemento curado"
MAX_ENTRIES = 500

# Los 21 acordes de Parfumo que usa el catálogo. Deben coincidir con ACCORDS en
# web/src/lib/context.ts: un acorde nuevo no tendría estimación de clima, momento ni estilo.
ALLOWED_ACCORDS = (
    "animal", "aquatic", "chypre", "citrus", "creamy", "earthy", "floral", "fougère", "fresh",
    "fruity", "gourmand", "green", "leathery", "oriental", "powdery", "resinous", "smoky", "spicy",
    "sweet", "synthetic", "woody",
)
TIERS = ("top", "heart", "base")

_TOP_KEYS = {"version", "entries"}
_ENTRY_KEYS = {"brand", "name", "year", "concentration", "accords", "notes", "otherNotes", "sources", "curatedAt",
               "segment", "positioningTier", "accordsFrom"}
_REQUIRED_ENTRY_KEYS = _ENTRY_KEYS - {"otherNotes", "segment", "positioningTier", "accordsFrom"}
# Overrides manuales opcionales del segmento y del posicionamiento orientativo (ver houses.py).
SEGMENTS = ("designer", "niche", "arab", "classic")
POSITIONING_TIERS = ("accessible", "mid_range", "luxury_niche")
_SOURCE_KEYS = {"title", "url"}
# «®» va permitido porque Parfumo escribe así las moléculas de marca («akigalawood®», «mahonial®»):
# sin él, la nota del suplemento no coincidiría con la del catálogo.
_NOTE_RE = re.compile(r"^[a-z0-9àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ'’&().®\- ]{1,60}$")
# Control y formato invisible (bidi, ancho cero), que pueden disfrazar un nombre.
_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]")
_HTTPS_RE = re.compile(r"^https://[a-z0-9.-]+\.[a-z]{2,}(/\S*)?$", re.IGNORECASE)
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class SupplementError(ValueError):
    """Error de validación con la ruta del campo problemático."""


@dataclass(frozen=True)
class Supplement:
    brand: str
    name: str
    year: int | None
    concentration: str | None
    accords: tuple[str, ...]
    notes: dict[str, tuple[str, ...]]
    other_notes: tuple[str, ...] = field(default_factory=tuple)
    segment: str | None = None
    positioning_tier: str | None = None
    accords_from: str = "source"

    @property
    def key(self) -> str:
        return f"{self.brand.lower()}|{self.name.lower()}|{self.year}"


def _fail(path: str, message: str) -> None:
    raise SupplementError(f"{path}: {message}")


def _check_keys(obj: object, allowed: set[str], required: set[str], path: str) -> dict:
    if not isinstance(obj, dict):
        _fail(path, "debe ser un objeto")
    unknown = set(obj) - allowed
    if unknown:
        _fail(path, f"claves desconocidas {sorted(unknown)}")
    missing = required - set(obj)
    if missing:
        _fail(path, f"faltan claves {sorted(missing)}")
    return obj


def _text(value: object, path: str, max_len: int) -> str:
    if not isinstance(value, str):
        _fail(path, "debe ser texto")
    text = value.strip()
    if not text or len(text) > max_len:
        _fail(path, f"debe tener entre 1 y {max_len} caracteres")
    if _CONTROL_RE.search(text) or "<" in text or ">" in text:
        _fail(path, "contiene caracteres no permitidos")
    if text != value:
        _fail(path, "no debe tener espacios al principio ni al final")
    return text


def _note_list(value: object, path: str, max_items: int) -> tuple[str, ...]:
    if not isinstance(value, list) or len(value) > max_items:
        _fail(path, f"debe ser una lista de hasta {max_items} notas")
    notes: list[str] = []
    for n, item in enumerate(value):
        if not isinstance(item, str) or not _NOTE_RE.match(item):
            _fail(f"{path}[{n}]", "nota inválida (minúsculas, sin comas, máximo 60 caracteres)")
        if item in notes:
            _fail(f"{path}[{n}]", f"nota repetida «{item}»")
        notes.append(item)
    return tuple(notes)


def _entry(obj: object, path: str) -> Supplement:
    entry = _check_keys(obj, _ENTRY_KEYS, _REQUIRED_ENTRY_KEYS, path)
    brand = _text(entry["brand"], f"{path}.brand", 120)
    name = _text(entry["name"], f"{path}.name", 200)

    year = entry["year"]
    if year is not None and (isinstance(year, bool) or not isinstance(year, int) or not 1700 <= year <= date.today().year + 1):
        _fail(f"{path}.year", "debe ser un año entero válido o null")

    concentration = entry["concentration"]
    if concentration is not None:
        concentration = _text(concentration, f"{path}.concentration", 80)

    accords = entry["accords"]
    if not isinstance(accords, list) or not 1 <= len(accords) <= 10:
        _fail(f"{path}.accords", "debe ser una lista de 1 a 10 acordes, en orden de importancia")
    for n, accord in enumerate(accords):
        if accord not in ALLOWED_ACCORDS:
            _fail(f"{path}.accords[{n}]", f"acorde «{accord}» fuera del vocabulario estándar")
    if len(set(accords)) != len(accords):
        _fail(f"{path}.accords", "acordes repetidos")

    notes_obj = _check_keys(entry["notes"], set(TIERS), set(TIERS), f"{path}.notes")
    notes = {tier: _note_list(notes_obj[tier], f"{path}.notes.{tier}", 30) for tier in TIERS}
    other = _note_list(entry.get("otherNotes", []), f"{path}.otherNotes", 30)
    all_notes = [n for tier in TIERS for n in notes[tier]] + list(other)
    if len(set(all_notes)) != len(all_notes):
        _fail(f"{path}.notes", "una nota aparece en más de una capa")

    sources = entry["sources"]
    if not isinstance(sources, list) or not 1 <= len(sources) <= 10:
        _fail(f"{path}.sources", "hace falta al menos una fuente pública (máximo 10)")
    for n, source in enumerate(sources):
        src = _check_keys(source, _SOURCE_KEYS, _SOURCE_KEYS, f"{path}.sources[{n}]")
        _text(src["title"], f"{path}.sources[{n}].title", 120)
        url = src["url"]
        if not isinstance(url, str) or len(url) > 300 or not _HTTPS_RE.match(url):
            _fail(f"{path}.sources[{n}].url", "debe ser una URL https")

    curated = entry["curatedAt"]
    if not isinstance(curated, str) or not _DATE_RE.match(curated):
        _fail(f"{path}.curatedAt", "debe ser una fecha AAAA-MM-DD")
    try:
        date.fromisoformat(curated)
    except ValueError:
        _fail(f"{path}.curatedAt", "fecha inválida")

    # «accordsFrom: "notes"»: la fuente publica las notas pero no los acordes; el curador los dedujo de
    # esas notas. Se declara para no hacerlos pasar por un dato de la fuente.
    accords_from = entry.get("accordsFrom", "source")
    if accords_from not in ("source", "notes"):
        _fail(f"{path}.accordsFrom", 'debe ser "source" o "notes"')

    segment = entry.get("segment")
    if segment is not None and segment not in SEGMENTS:
        _fail(f"{path}.segment", f"debe ser uno de {SEGMENTS}")
    tier = entry.get("positioningTier")
    if tier is not None and tier not in POSITIONING_TIERS:
        _fail(f"{path}.positioningTier", f"debe ser uno de {POSITIONING_TIERS}")

    return Supplement(brand, name, year, concentration, tuple(accords), notes, other, segment, tier, accords_from)


def parse_supplements(data: object) -> list[Supplement]:
    """Valida el contenido ya decodificado de supplements.json y devuelve las entradas."""
    root = _check_keys(data, _TOP_KEYS, _TOP_KEYS, "supplements")
    if type(root["version"]) is not int or root["version"] != FORMAT_VERSION:
        _fail("supplements.version", f"debe ser {FORMAT_VERSION}")
    entries = root["entries"]
    if not isinstance(entries, list) or len(entries) > MAX_ENTRIES:
        _fail("supplements.entries", f"debe ser una lista de hasta {MAX_ENTRIES} entradas")
    out: list[Supplement] = []
    seen: set[str] = set()
    for n, obj in enumerate(entries):
        sup = _entry(obj, f"supplements.entries[{n}]")
        if sup.key in seen:
            _fail(f"supplements.entries[{n}]", f"entrada duplicada ({sup.brand} {sup.name} {sup.year})")
        seen.add(sup.key)
        out.append(sup)
    return out


def load_supplements(path: Path) -> list[Supplement]:
    """Lee y valida el archivo. Un JSON inválido o un campo incorrecto detienen el build."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SupplementError(f"{path.name} no es JSON válido: {exc}") from exc
    return parse_supplements(data)
