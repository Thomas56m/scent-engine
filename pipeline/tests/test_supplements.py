"""Pruebas del validador de suplementos curados y de su integración en el ETL.

Ejecutar desde pipeline/:  python -m unittest discover -s tests -v
"""

from __future__ import annotations

import copy
import re
import json
import sys
import tempfile
import unittest
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PIPELINE_DIR))

import pandas as pd  # noqa: E402

import build_dataset  # noqa: E402
from creator_picks import CreatorPickError, load_creator_picks, parse_creator_picks  # noqa: E402
from houses import HouseError, classify, house_key, load_houses, parse_houses  # noqa: E402
from supplements import ALLOWED_ACCORDS, SupplementError, load_supplements, parse_supplements  # noqa: E402

VALID_ENTRY = {
    "brand": "Casa Ejemplo",
    "name": "Prueba Ámbar",
    "year": 2025,
    "concentration": "Eau de Parfum",
    "accords": ["sweet", "woody"],
    "notes": {"top": ["bergamot"], "heart": ["iris"], "base": ["vanilla", "musk"]},
    "sources": [{"title": "Ficha del fabricante", "url": "https://example.com/prueba"}],
    "curatedAt": "2026-12-02",
}


def doc(*entries: dict) -> dict:
    return {"version": 1, "entries": [copy.deepcopy(e) for e in entries]}


def with_changes(**changes: object) -> dict:
    entry = copy.deepcopy(VALID_ENTRY)
    entry.update(changes)
    return entry


class ValidatorTests(unittest.TestCase):
    def test_valid_entry(self) -> None:
        [sup] = parse_supplements(doc(VALID_ENTRY))
        self.assertEqual(sup.accords, ("sweet", "woody"))
        self.assertEqual(sup.notes["base"], ("vanilla", "musk"))
        self.assertEqual(sup.other_notes, ())

    def test_other_notes_are_optional(self) -> None:
        [sup] = parse_supplements(doc(with_changes(otherNotes=["coconut"])))
        self.assertEqual(sup.other_notes, ("coconut",))

    def test_rejects_invalid_input(self) -> None:
        cases = {
            "clave desconocida": doc(with_changes(rating=8.5)),
            "votos": doc(with_changes(votes=10)),
            "sin fuentes": doc(with_changes(sources=[])),
            "fuente http": doc(with_changes(sources=[{"title": "x", "url": "http://example.com"}])),
            "fuente javascript": doc(with_changes(sources=[{"title": "x", "url": "javascript:alert(1)"}])),
            "acorde desconocido": doc(with_changes(accords=["tropical"])),
            "sin acordes": doc(with_changes(accords=[])),
            "acorde repetido": doc(with_changes(accords=["sweet", "sweet"])),
            "nota en mayúsculas": doc(with_changes(notes={"top": ["Bergamot"], "heart": [], "base": []})),
            "nota con coma": doc(with_changes(notes={"top": ["a, b"], "heart": [], "base": []})),
            "nota en dos capas": doc(with_changes(notes={"top": ["musk"], "heart": [], "base": ["musk"]})),
            "falta una capa": doc(with_changes(notes={"top": [], "heart": []})),
            "html en el nombre": doc(with_changes(name="<b>Prueba</b>")),
            "nombre vacío": doc(with_changes(name="")),
            "año futuro": doc(with_changes(year=2999)),
            "año booleano": doc(with_changes(year=True)),
            "fecha inválida": doc(with_changes(curatedAt="2026-13-40")),
            "duplicado": doc(VALID_ENTRY, VALID_ENTRY),
            "versión": {"version": 2, "entries": []},
            "versión decimal": {"version": 1.0, "entries": []},
            "bidi en el nombre": doc(with_changes(name="Prueba\u202eÁmbar")),
            "raíz extra": {"version": 1, "entries": [], "extra": True},
            "segmento desconocido": doc(with_changes(segment="mass")),
            "posicionamiento con precio": doc(with_changes(positioningTier="$$")),
            "origen de acordes desconocido": doc(with_changes(accordsFrom="ai")),
        }
        for label, data in cases.items():
            with self.subTest(label):
                with self.assertRaises(SupplementError):
                    parse_supplements(data)

    def test_manual_overrides_are_optional(self) -> None:
        [sup] = parse_supplements(doc(with_changes(segment="arab", positioningTier="accessible")))
        self.assertEqual((sup.segment, sup.positioning_tier), ("arab", "accessible"))
        [plain] = parse_supplements(doc(VALID_ENTRY))
        self.assertIsNone(plain.segment)
        self.assertIsNone(plain.positioning_tier)

    def test_trademarked_notes_match_catalog_spelling(self) -> None:
        notes = {"top": ["bergamot"], "heart": ["mahonial®"], "base": ["akigalawood®"]}
        [sup] = parse_supplements(doc(with_changes(notes=notes)))
        self.assertEqual(sup.notes["base"], ("akigalawood®",))
        with self.assertRaises(SupplementError):
            parse_supplements(doc(with_changes(notes={"top": ["bergamot™"], "heart": [], "base": []})))

    def test_accords_from_notes_is_declared(self) -> None:
        [sup] = parse_supplements(doc(with_changes(accordsFrom="notes")))
        self.assertEqual(sup.accords_from, "notes")
        self.assertEqual(parse_supplements(doc(VALID_ENTRY))[0].accords_from, "source")

    def test_accords_match_web_vocabulary(self) -> None:
        context_ts = (PIPELINE_DIR.parent / "web" / "src" / "lib" / "context.ts").read_text(encoding="utf-8")
        block = context_ts.split("const ACCORDS", 1)[1].split("\n}\n", 1)[0]
        keys = set(re.findall(r"^  '?([a-zà-ÿ]+)'?: \{", block, flags=re.MULTILINE))
        self.assertEqual(keys, set(ALLOWED_ACCORDS))

    def test_repository_file_is_valid(self) -> None:
        supplements = load_supplements(PIPELINE_DIR / "data" / "supplements.json")
        names = {(s.brand, s.name) for s in supplements}
        self.assertIn(("Rasasi", "Hawas Malibu"), names)
        self.assertIn(("Rasasi", "Hawas for Him"), names)

    def test_invalid_json_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "supplements.json"
            path.write_text("{no es json", encoding="utf-8")
            with self.assertRaises(SupplementError):
                load_supplements(path)


class HouseTests(unittest.TestCase):
    def setUp(self) -> None:
        self.houses = load_houses(PIPELINE_DIR / "data" / "houses.json")

    def test_key_ignores_script_variants_and_accents(self) -> None:
        self.assertEqual(house_key("Lattafa / لطافة"), "lattafa")
        self.assertEqual(house_key("Hermès"), "hermes")

    def test_known_house(self) -> None:
        c = classify(self.houses, "Lattafa / لطافة", "Khamrah", "Eau de Parfum", 2022)
        self.assertEqual((c.segment, c.tier, c.basis), ("arab", "accessible", "house"))

    def test_exclusive_line_and_light_format(self) -> None:
        self.assertEqual(classify(self.houses, "Giorgio Armani", "Armani Privé Rouge Malachite", "", 2013).tier,
                         "luxury_niche")
        self.assertEqual(classify(self.houses, "Dior", "Sauvage", "Body Spray", 2016).tier, "accessible")

    def test_classic_and_unknown(self) -> None:
        self.assertEqual(classify(self.houses, "Chanel", "No 5", "Parfum", 1921).segment, "classic")
        unknown = classify(self.houses, "Casa Inventada", "X", "", 2020)
        self.assertEqual((unknown.segment, unknown.tier, unknown.basis), ("niche", None, "heuristic"))
        self.assertEqual(classify(self.houses, "Dar Al Teeb", "X", "", 2020).segment, "arab")

    def test_override_wins(self) -> None:
        c = classify(self.houses, "Zara", "X", "", 2024, override_tier="mid_range")
        self.assertEqual((c.tier, c.basis), ("mid_range", "manual"))

    def test_rejects_invalid_files(self) -> None:
        bad = [
            {"version": 1, "note": "", "groups": [{"segment": "mass", "tier": "accessible", "houses": ["X"]}]},
            {"version": 1, "note": "", "groups": [{"segment": "niche", "tier": "$$$", "houses": ["X"]}]},
            {"version": 1, "note": "", "groups": [{"segment": "niche", "tier": "accessible", "houses": ["X", "x"]}]},
            {"version": 2, "note": "", "groups": []},
        ]
        for data in bad:
            with self.subTest(data=data), self.assertRaises(HouseError):
                parse_houses(data)


class CreatorPickTests(unittest.TestCase):
    PICK = {"brand": "Dior", "name": "Sauvage", "year": 2015, "creator": "gus-fragrance", "tag": "reviewed",
            "source": {"title": "Video", "url": "https://example.com/v"}, "curatedAt": "2026-12-02"}

    def test_repository_file_is_valid(self) -> None:
        load_creator_picks(PIPELINE_DIR / "data" / "creator_picks.json")

    def test_rejects_quotes_ratings_and_unknown_creators(self) -> None:
        bad = [
            dict(self.PICK, quote="lo mejor del año"),
            dict(self.PICK, rating=9),
            dict(self.PICK, creator="otro"),
            dict(self.PICK, tag="favorito"),
            dict(self.PICK, source={"title": "x", "url": "http://example.com"}),
        ]
        for pick in bad:
            with self.subTest(pick=pick), self.assertRaises(CreatorPickError):
                parse_creator_picks({"version": 1, "note": "", "picks": [pick]})


class PipelineIntegrationTests(unittest.TestCase):
    """ETL completo sobre un CSV mínimo: los suplementos salen sin votos ni calificación y marcados."""

    def build(self, supplements: list[dict], rows: list[dict]) -> dict:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            csv_path = tmp_path / "mini.csv"
            pd.DataFrame(rows).to_csv(csv_path, index=False)
            sup_path = tmp_path / "supplements.json"
            sup_path.write_text(json.dumps(doc(*supplements)), encoding="utf-8")
            out = tmp_path / "db.json"
            picks_path = tmp_path / "picks.json"
            picks_path.write_text(json.dumps({"version": 1, "note": "x", "picks": self.picks}), encoding="utf-8")
            build_dataset.run(csv_path, out, min_votes=30, max_mb=2.5, supplements_path=sup_path,
                              creator_picks_path=picks_path)
            return json.loads(out.read_text(encoding="utf-8"))

    picks: list[dict] = []

    ROWS = [
        {"perfume_name": "Uno", "brand_name": "Marca A", "release_year": 2020, "concentration": "Eau de Toilette",
         "rating_value": 7.5, "rating_count": 120, "top_notes": "Bergamot, Lemon", "middle_notes": "Iris",
         "base_notes": "Musk", "main_accords": "Fresh, Citrus"},
        {"perfume_name": "Dos", "brand_name": "Marca B", "release_year": 2021, "concentration": "Eau de Parfum",
         "rating_value": 8.0, "rating_count": 80, "top_notes": "Pear", "middle_notes": "Rose",
         "base_notes": "Vanilla", "main_accords": "Sweet, Floral"},
    ]

    def test_supplements_are_marked_without_votes(self) -> None:
        db = self.build([with_changes(otherNotes=["coconut"])], self.ROWS)
        self.assertEqual(db["version"], 4)
        self.assertEqual(db["supplements"]["origin"], "suplemento curado")
        [sid] = db["supplements"]["ids"]
        tuple_ = next(p for p in db["perfumes"] if p[0] == sid)
        self.assertEqual(tuple_[1], "Prueba Ámbar")
        self.assertIsNone(tuple_[5])  # sin calificación
        self.assertEqual(tuple_[6], 0)  # sin votos
        codes = dict(zip((db["vocab"][i] for i in tuple_[7]), tuple_[8]))
        self.assertEqual(codes["n:vanilla"], 3)  # fondo
        self.assertEqual(codes["n:bergamot"], 1)  # salida
        self.assertEqual(codes["n:coconut"], 4)  # sin capa
        self.assertEqual(codes["a:sweet"], 10)  # acorde principal
        self.assertEqual(codes["a:woody"], 11)  # segundo acorde
        self.assertNotIn("https://example.com/prueba", json.dumps(db))  # las fuentes no se exportan

    def test_repeated_note_keeps_deepest_layer(self) -> None:
        rows = [dict(self.ROWS[0], top_notes="Musk, Lemon", base_notes="Musk")]
        db = self.build([], rows)
        [p] = db["perfumes"]
        codes = dict(zip((db["vocab"][i] for i in p[7]), p[8]))
        self.assertEqual(codes["n:musk"], 3)

    def test_segment_and_tier_are_exported(self) -> None:
        db = self.build([with_changes(brand="Lattafa", positioningTier="mid_range")], self.ROWS)
        by_name = {p[1]: p for p in db["perfumes"]}
        sup = by_name["Prueba Ámbar"]
        self.assertEqual(db["segments"][sup[9]], "arab")  # casa conocida
        self.assertEqual(db["tiers"][sup[10]], "mid_range")  # override manual
        self.assertEqual(db["bases"][sup[11]], "manual")
        unknown = by_name["Uno"]  # «Marca A» no está en houses.json
        self.assertEqual(db["bases"][unknown[11]], "heuristic")
        self.assertIsNone(unknown[10])  # sin franja: no se adivina

    def test_creator_pick_must_exist_and_exports_no_url(self) -> None:
        self.picks = [{"brand": "Marca A", "name": "Uno", "year": 2020, "creator": "el-veritas", "tag": "reviewed",
                       "source": {"title": "Video", "url": "https://example.com/video"}, "curatedAt": "2026-12-02"}]
        try:
            db = self.build([], self.ROWS)
            [[pid, creator, tag]] = db["creatorPicks"]["picks"]
            self.assertEqual(db["creatorPicks"]["creators"][creator], "el-veritas")
            self.assertEqual(db["creatorPicks"]["tags"][tag], "reviewed")
            self.assertIn(pid, {p[0] for p in db["perfumes"]})
            self.assertNotIn("example.com", json.dumps(db))
            self.picks = [dict(self.picks[0], name="No existe")]
            with self.assertRaises(SystemExit):
                self.build([], self.ROWS)
        finally:
            self.picks = []

    def test_display_name_is_split_but_id_is_stable(self) -> None:
        name, conc = build_dataset.split_display_name("Tempest XerJoff 2023 Parfum", "XerJoff", "")
        self.assertEqual((name, conc), ("Tempest", "Parfum"))
        name, conc = build_dataset.split_display_name("Black Opium Yves Saint Laurent 2024 Eau de Parfum Over Red",
                                                      "Yves Saint Laurent", "Eau de Parfum Over Red")
        self.assertEqual((name, conc), ("Black Opium", "Eau de Parfum Over Red"))
        self.assertEqual(build_dataset.split_display_name("Sauvage", "Dior", ""), ("Sauvage", ""))

    def test_duplicate_of_catalog_fails(self) -> None:
        dup = with_changes(brand="Marca A", name="Uno", year=2020)
        with self.assertRaises(SystemExit):
            self.build([dup], self.ROWS)


if __name__ == "__main__":
    unittest.main()
