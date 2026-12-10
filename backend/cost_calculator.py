"""Cost from procurement quantities. Waste is included once, via procurement."""

from __future__ import annotations

from backend.materials_data import material_map
from backend.models import BuildingSpec


def apply_waste_and_cost(spec: BuildingSpec, items: list[dict]) -> dict:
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
    prio_mult = {"budget": 0.78, "balanced": 1.0, "max_green": 1.24}.get(
        getattr(spec, "interior_priority", "balanced"),
        1.0,
    )
    lines = []
    material_total = 0.0
    waste_cost = 0.0
    for item in items:
        record = catalog[item["material_id"]]
        net = float(item["net"])
        waste_rate = float(item["waste_rate"])
        procurement = net * (1 + waste_rate)
        waste = procurement - net
        base_price = float(record["price_per_unit"])
        price = round(base_price * prio_mult, 2) if record["category"] in interior_cats else base_price
        cost = procurement * price
        material_total += cost
        waste_cost += waste * price
        lines.append(
            {
                **item,
                "net": round(net, 4),
                "procurement": round(procurement, 4),
                "waste": round(waste, 4),
                "unit_price": price,
                "cost": round(cost, 2),
                "currency": "INR",
            }
        )

    labour = material_total * spec.labour_percent
    subtotal = material_total + labour
    contingency = subtotal * spec.contingency_percent
    total = subtotal + contingency
    remaining = spec.budget - total

    return {
        "lines": lines,
        "material_total": round(material_total, 2),
        "labour": round(labour, 2),
        "labour_percent": spec.labour_percent,
        "contingency": round(contingency, 2),
        "contingency_percent": spec.contingency_percent,
        "total": round(total, 2),
        "budget": spec.budget,
        "remaining": round(remaining, 2),
        "within_budget": total <= spec.budget + 1e-6,
        "currency": "INR",
        "waste_cost": round(waste_cost, 2),
        "formula": "Total = (Σ procurement × price + labour) × (1 + contingency)",
        "note": (
            "Procurement quantity = net × (1 + waste rate). "
            "Cost uses procurement once. Waste is not added a second time. "
            "Labour is a site-overhead allowance equal to labour_percent × material cost, "
            "not a contractor quote."
        ),
    }
