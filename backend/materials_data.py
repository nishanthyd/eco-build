"""Load and validate the local material dataset."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

DATA_PATH = Path(__file__).resolve().parent / "data" / "materials.json"
DECISION_CATEGORIES = ("cement", "blocks", "steel", "insulation", "roofing", "glass")
REQUIRED_CONSUMABLES = ("river_sand", "coarse_aggregate", "interior_paint")


def validate_dataset(data: dict) -> None:
    if not isinstance(data, dict):
        raise ValueError("Material dataset must be a JSON object.")
    materials = data.get("materials")
    rates = data.get("rates")
    wall_u = data.get("wall_u")
    if not isinstance(materials, list) or not materials:
        raise ValueError("Material dataset has no materials list.")
    if not isinstance(rates, dict):
        raise ValueError("Material dataset is missing calculation rates.")
    if not isinstance(wall_u, dict):
        raise ValueError("Material dataset is missing wall U-values.")

    ids: set[str] = set()
    by_category: dict[str, list[str]] = {}
    for record in materials:
        if not isinstance(record, dict):
            raise ValueError("A material record is not an object.")
        mid = record.get("id")
        if not isinstance(mid, str) or not mid:
            raise ValueError("A material is missing an id.")
        if mid in ids:
            raise ValueError(f"Duplicate material id: {mid}")
        ids.add(mid)
        for key in (
            "name",
            "category",
            "unit",
            "price_per_unit",
            "carbon_kgco2e_per_unit",
            "waste_rate",
            "properties",
            "data_provenance",
            "verified",
        ):
            if key not in record:
                raise ValueError(f"Material {mid} is missing {key}.")
        price = float(record["price_per_unit"])
        carbon = float(record["carbon_kgco2e_per_unit"])
        waste = float(record["waste_rate"])
        if price < 0 or carbon < 0:
            raise ValueError(f"Material {mid} has a negative price or emission factor.")
        if not 0 <= waste <= 0.5:
            raise ValueError(f"Material {mid} has a waste rate outside 0–0.5.")
        if not isinstance(record["properties"], dict):
            raise ValueError(f"Material {mid} properties must be an object.")
        if record["verified"] is not False and record.get("supplier") in (None, ""):
            raise ValueError(f"Material {mid} is marked verified without a supplier.")
        by_category.setdefault(record["category"], []).append(mid)

    for category in DECISION_CATEGORIES:
        if not by_category.get(category):
            raise ValueError(f"No materials in category {category}.")
    for consumable in REQUIRED_CONSUMABLES:
        if consumable not in ids:
            raise ValueError(f"Missing consumable material {consumable}.")

    for block_id in by_category["blocks"]:
        record = next(item for item in materials if item["id"] == block_id)
        props = record["properties"]
        for key in (
            "unit_volume_m3",
            "external_thickness_m",
            "internal_thickness_m",
            "mortar_fraction",
        ):
            if key not in props:
                raise ValueError(f"Block {block_id} is missing {key}.")
            if float(props[key]) <= 0:
                raise ValueError(f"Block {block_id} has an invalid {key}.")
        if not 0 < float(props["mortar_fraction"]) < 0.6:
            raise ValueError(f"Block {block_id} mortar fraction is not usable.")

    for glass_id in by_category["glass"]:
        props = next(item for item in materials if item["id"] == glass_id)["properties"]
        if "u_value" not in props or "shgc" not in props:
            raise ValueError(f"Glass {glass_id} needs u_value and shgc.")

    for roof_id in by_category["roofing"]:
        props = next(item for item in materials if item["id"] == roof_id)["properties"]
        if "u_value" not in props:
            raise ValueError(f"Roofing {roof_id} needs a u_value.")


@lru_cache(maxsize=1)
def dataset() -> dict:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    validate_dataset(data)
    return data


def materials() -> list[dict]:
    return dataset()["materials"]


def material_map() -> dict[str, dict]:
    return {item["id"]: item for item in materials()}


def rates() -> dict:
    return dataset()["rates"]


def by_category(category: str) -> list[dict]:
    return [item for item in materials() if item["category"] == category]


def ensure_selection(materials: dict) -> None:
    catalog = material_map()
    expected = {
        "cement": "cement",
        "blocks": "blocks",
        "steel": "steel",
        "insulation": "insulation",
        "roofing": "roofing",
        "glass": "glass",
    }
    for field, category in expected.items():
        material_id = materials.get(field) if isinstance(materials, dict) else getattr(materials, field)
        record = catalog.get(material_id)
        if record is None or record["category"] != category:
            raise ValueError(f"{field} material '{material_id}' is not in the dataset.")


def require_material(material_id: str) -> dict:
    found = material_map().get(material_id)
    if found is None:
        raise KeyError(material_id)
    return found
