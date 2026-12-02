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
        }
        for label, data in cases.items():
            with self.subTest(label):
                with self.assertRaises(SupplementError):
                    parse_supplements(data)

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
            build_dataset.run(csv_path, out, min_votes=30, max_mb=2.5, supplements_path=sup_path)
            return json.loads(out.read_text(encoding="utf-8"))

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
        self.assertEqual(db["version"], 3)
        self.assertEqual(db["supplements"]["origin"], "suplemento curado")
        [sid] = db["supplements"]["ids"]
        tuple_ = next(p for p in db["perfumes"] if p[0] == sid)
        self.assertEqual(tuple_[1], "Prueba Ámbar")
        self.assertIsNone(tuple_[5])  # sin calificación
        self.assertEqual(tuple_[6], 0)  # sin votos
        weights = dict(zip((db["vocab"][i] for i in tuple_[7]), tuple_[8]))
        self.assertEqual(weights["n:vanilla"], 140)  # fondo
        self.assertEqual(weights["n:coconut"], 90)  # sin capa
        self.assertEqual(weights["a:sweet"], 80)  # primer acorde
        self.assertNotIn("https://example.com/prueba", json.dumps(db))  # las fuentes no se exportan

    def test_duplicate_of_catalog_fails(self) -> None:
        dup = with_changes(brand="Marca A", name="Uno", year=2020)
        with self.assertRaises(SystemExit):
            self.build([dup], self.ROWS)


if __name__ == "__main__":
    unittest.main()
