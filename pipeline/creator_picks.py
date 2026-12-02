"""
Etiquetas curadas de creadores de contenido (data/creator_picks.json).

Una entrada dice solo un hecho comprobable: «este creador reseñó este perfume en un video público».
No guarda citas, transcripciones, calificaciones ni opiniones atribuidas (Ley 1480: información
veraz; y respeto a la obra del creador). Cada entrada exige una fuente https y una fecha de curaduría.
Las URLs no se exportan a perfumes_db.json: la interfaz solo muestra la etiqueta y, aparte, enlaces
de búsqueda que arma en el navegador.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

FORMAT_VERSION = 1
CREATORS = ("gus-fragrance", "el-veritas")
TAGS = ("reviewed",)
MAX_PICKS = 2_000

_KEYS = {"brand", "name", "year", "creator", "tag", "source", "curatedAt"}
_HTTPS_RE = re.compile(r"^https://[a-z0-9.-]+\.[a-z]{2,}(/\S*)?$", re.IGNORECASE)
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class CreatorPickError(ValueError):
    """creator_picks.json inválido."""


@dataclass(frozen=True)
class CreatorPick:
    brand: str
    name: str
    year: int | None
    creator: str
    tag: str


def _fail(path: str, message: str) -> None:
    raise CreatorPickError(f"{path}: {message}")


def _text(value: object, path: str) -> str:
    if not isinstance(value, str) or not 1 <= len(value) <= 200 or value != value.strip() or "<" in value or ">" in value:
        _fail(path, "texto inválido")
    return value


def parse_creator_picks(data: object) -> list[CreatorPick]:
    if not isinstance(data, dict) or set(data) != {"version", "note", "picks"}:
        _fail("creator_picks", "debe tener exactamente version, note y picks")
    if type(data["version"]) is not int or data["version"] != FORMAT_VERSION:
        _fail("creator_picks.version", f"debe ser {FORMAT_VERSION}")
    picks = data["picks"]
    if not isinstance(picks, list) or len(picks) > MAX_PICKS:
        _fail("creator_picks.picks", f"debe ser una lista de hasta {MAX_PICKS} entradas")
    out: list[CreatorPick] = []
    seen: set[tuple[str, str, int | None, str]] = set()
    for n, obj in enumerate(picks):
        path = f"creator_picks.picks[{n}]"
        if not isinstance(obj, dict) or set(obj) != _KEYS:
            _fail(path, f"debe tener exactamente {sorted(_KEYS)}")
        brand = _text(obj["brand"], f"{path}.brand")
        name = _text(obj["name"], f"{path}.name")
        year = obj["year"]
        if year is not None and (isinstance(year, bool) or not isinstance(year, int) or not 1700 <= year <= 2100):
            _fail(f"{path}.year", "año inválido")
        if obj["creator"] not in CREATORS:
            _fail(f"{path}.creator", f"creador desconocido (usa uno de {CREATORS})")
        if obj["tag"] not in TAGS:
            _fail(f"{path}.tag", f"etiqueta desconocida (usa una de {TAGS})")
        src = obj["source"]
        if not isinstance(src, dict) or set(src) != {"title", "url"}:
            _fail(f"{path}.source", "debe tener title y url")
        _text(src["title"], f"{path}.source.title")
        if not isinstance(src["url"], str) or len(src["url"]) > 300 or not _HTTPS_RE.match(src["url"]):
            _fail(f"{path}.source.url", "debe ser una URL https")
        if not isinstance(obj["curatedAt"], str) or not _DATE_RE.match(obj["curatedAt"]):
            _fail(f"{path}.curatedAt", "debe ser AAAA-MM-DD")
        try:
            date.fromisoformat(obj["curatedAt"])
        except ValueError:
            _fail(f"{path}.curatedAt", "fecha inválida")
        key = (brand.lower(), name.lower(), year, obj["creator"])
        if key in seen:
            _fail(path, "entrada duplicada")
        seen.add(key)
        out.append(CreatorPick(brand, name, year, obj["creator"], obj["tag"]))
    return out


def load_creator_picks(path: Path) -> list[CreatorPick]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise CreatorPickError(f"{path.name} no es JSON válido: {exc}") from exc
    return parse_creator_picks(data)
