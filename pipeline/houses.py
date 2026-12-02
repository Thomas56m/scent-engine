"""
Segmento y posicionamiento orientativo de cada perfume (esquema v4).

  - segment: "designer" | "niche" | "arab" | "classic"
  - positioningTier: "accessible" ($) | "mid_range" ($$) | "luxury_niche" ($$$) o None (sin datos)
  - basis: de dónde sale la clasificación: "house" (data/houses.json), "manual" (override en
    data/supplements.json) o "heuristic" (casa desconocida: regla documentada abajo)

Ley 1480 de 2011: el posicionamiento NO es un precio ni una oferta. Resume en qué franja del mercado se
mueve una casa y la interfaz lo rotula siempre como «Posicionamiento orientativo por casa».

Reglas deterministas (mismo resultado en cada ejecución):
  1. La casa se busca por clave normalizada (minúsculas, sin tildes, solo la parte antes de « / »),
     así «Lattafa / لطافة» y «Lattafa» coinciden.
  2. Un override manual (suplemento) manda sobre todo lo demás.
  3. Casa conocida: segmento y franja de houses.json. Las líneas exclusivas de una casa de diseñador
     (palabras de EXCLUSIVE_LINE_RE en el nombre) suben a «luxury_niche». Brumas corporales, after
     shave y similares (LIGHT_FORMAT_RE en la concentración) bajan una franja.
  4. Casa desconocida: segmento «arab» si el nombre de la casa trae escritura árabe o una palabra de
     ARAB_HINT_RE; si no, «niche» (las casas pequeñas e independientes son mayoría en Parfumo). La
     franja queda en None: no la adivinamos.
  5. Un lanzamiento anterior a CLASSIC_BEFORE (año conocido) de una casa que no es árabe se marca como
     «classic».
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path

FORMAT_VERSION = 1
SEGMENTS = ("designer", "niche", "arab", "classic")
TIERS = ("accessible", "mid_range", "luxury_niche")
BASES = ("house", "manual", "heuristic")
CLASSIC_BEFORE = 1990

EXCLUSIVE_LINE_RE = re.compile(
    r"(\bpriv[ée]e?\b|\bprivate blend\b|\bles exclusifs\b|\bl'art (et|&) la mati[èe]re\b|\ble vestiaire\b|"
    r"\bhaute parfumerie\b|\bcollection extraordinaire\b)",
    re.IGNORECASE,
)
LIGHT_FORMAT_RE = re.compile(r"(body (spray|mist|splash)|fragrance mist|hair|after.?shave|apr[èe]s.?rasage|deodorant)",
                             re.IGNORECASE)
ARAB_HINT_RE = re.compile(r"(\bal[ -]|\barabia|\bdubai\b|\battar\b|\boudh?\b.*\b(perfumes|house)\b)", re.IGNORECASE)
ARABIC_SCRIPT_RE = re.compile(r"[؀-ۿ]")


class HouseError(ValueError):
    """houses.json inválido."""


def house_key(brand: str) -> str:
    """«Lattafa / لطافة» → «lattafa». Minúsculas, sin tildes y sin espacios repetidos."""
    head = brand.split(" / ", 1)[0]
    text = unicodedata.normalize("NFKD", head).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", text).strip().lower()


@dataclass(frozen=True)
class House:
    segment: str
    tier: str


@dataclass(frozen=True)
class Classification:
    segment: str
    tier: str | None
    basis: str


def parse_houses(data: object) -> dict[str, House]:
    if not isinstance(data, dict) or set(data) != {"version", "note", "groups"}:
        raise HouseError("houses: debe tener exactamente version, note y groups")
    if type(data["version"]) is not int or data["version"] != FORMAT_VERSION:
        raise HouseError(f"houses.version: debe ser {FORMAT_VERSION}")
    groups = data["groups"]
    if not isinstance(groups, list):
        raise HouseError("houses.groups: debe ser una lista")
    out: dict[str, House] = {}
    for g, group in enumerate(groups):
        path = f"houses.groups[{g}]"
        if not isinstance(group, dict) or set(group) != {"segment", "tier", "houses"}:
            raise HouseError(f"{path}: debe tener segment, tier y houses")
        if group["segment"] not in SEGMENTS[:3]:
            raise HouseError(f"{path}.segment: debe ser designer, niche o arab")
        if group["tier"] not in TIERS:
            raise HouseError(f"{path}.tier: valor desconocido")
        if not isinstance(group["houses"], list):
            raise HouseError(f"{path}.houses: debe ser una lista")
        for h, name in enumerate(group["houses"]):
            if not isinstance(name, str) or not 1 <= len(name) <= 120:
                raise HouseError(f"{path}.houses[{h}]: nombre inválido")
            key = house_key(name)
            if key in out:
                raise HouseError(f"{path}.houses[{h}]: «{name}» aparece dos veces")
            out[key] = House(group["segment"], group["tier"])
    return out


def load_houses(path: Path) -> dict[str, House]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise HouseError(f"{path.name} no es JSON válido: {exc}") from exc
    return parse_houses(data)


def _step_down(tier: str) -> str:
    return TIERS[max(0, TIERS.index(tier) - 1)]


def classify(houses: dict[str, House], brand: str, name: str, concentration: str, year: int | None,
             override_segment: str | None = None, override_tier: str | None = None) -> Classification:
    house = houses.get(house_key(brand))
    if house is not None:
        segment, tier, basis = house.segment, house.tier, "house"
        if segment == "designer" and EXCLUSIVE_LINE_RE.search(name):
            tier = "luxury_niche"
        if concentration and LIGHT_FORMAT_RE.search(concentration):
            tier = _step_down(tier)
    else:
        arab = bool(ARABIC_SCRIPT_RE.search(brand) or ARAB_HINT_RE.search(brand))
        segment, tier, basis = ("arab" if arab else "niche"), None, "heuristic"

    if segment != "arab" and year is not None and year < CLASSIC_BEFORE:
        segment = "classic"

    if override_segment is not None or override_tier is not None:
        basis = "manual"
        segment = override_segment or segment
        tier = override_tier or tier
    return Classification(segment, tier, basis)
