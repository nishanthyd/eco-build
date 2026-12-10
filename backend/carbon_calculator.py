"""Embodied carbon from the same procurement quantities used for cost."""

from __future__ import annotations

from backend.materials_data import material_map


def compute_carbon(cost_result: dict, spec=None) -> dict:
    catalog = material_map()
    interior_cats = {
        "interior_flooring",
        "interior_wall_finish",
        "interior_joinery",
        "water_fixtures",
        "interior_fans",
        "interior_doors",
        "interior_electrical",
        "interior_plumbing",
    }
    c_mult = (
        {"budget": 1.22, "balanced": 1.0, "max_green": 0.84}.get(
            getattr(spec, "interior_priority", "balanced"),
            1.0,
        )
        if spec is not None
        else 1.0
    )
    lines = []
    total = 0.0
    for item in cost_result["lines"]:
        record = catalog[item["material_id"]]
        base_factor = float(record["carbon_kgco2e_per_unit"])
        factor = round(base_factor * c_mult, 4) if record["category"] in interior_cats else base_factor
        emissions = float(item["procurement"]) * factor
        total += emissions
        lines.append(
            {
                "material_id": item["material_id"],
                "name": item["name"],
                "unit": item["unit"],
                "procurement": item["procurement"],
                "factor_kgco2e_per_unit": factor,
                "emissions_kgco2e": round(emissions, 3),
                "provenance": catalog[item["material_id"]]["data_provenance"],
                "verified": False,
            }
        )
    shares = []
    for line in lines:
        percent = (line["emissions_kgco2e"] / total * 100) if total else 0.0
        shares.append({**line, "percent": round(percent, 2)})
    shares.sort(key=lambda row: row["emissions_kgco2e"], reverse=True)
    return {
        "lines": shares,
        "total_kgco2e": round(total, 3),
        "unit": "kgCO₂e",
        "formula": "Embodied carbon = Σ (procurement quantity × emission factor)",
        "note": (
            "Factors are illustrative demo values. Waste is included once because "
            "procurement quantity already contains the waste allowance. "
            "Biogenic storage and end-of-life credits are not claimed."
        ),
    }
