"""Compare catalogue alternatives using the calculation engine.

A lower unit price or a lower factor is not described as sustainable unless the
whole-building recalculation actually moves in that direction.
"""

from __future__ import annotations

from backend.analysis import analyze
from backend.materials_data import by_category, material_map
from backend.models import BuildingSpec
from backend.quantity_calculator import effective_roofing_id
from backend.sustainability_audit import build_material_advisories


FIELDS = ("cement", "blocks", "steel", "insulation", "roofing", "glass")


def _money(value: float) -> str:
    sign = "+" if value > 0 else ""
    return f"{sign}₹{value:,.0f}"


def _carbon(value: float) -> str:
    sign = "+" if value > 0 else ""
    return f"{sign}{value:,.0f} kgCO₂e"


def recommend(spec: BuildingSpec) -> dict:
    catalog = material_map()
    baseline = analyze(spec, detailed=False)
    advisories = build_material_advisories(spec)
    groups = []

    for field in FIELDS:
        current_id = effective_roofing_id(spec) if field == "roofing" else getattr(spec.materials, field)
        current = catalog[current_id]
        if field == "roofing" and spec.rooftop_garden:
            groups.append(
                {
                    "parameter": field,
                    "current_id": current_id,
                    "current_name": current["name"],
                    "alternatives": [],
                    "note": (
                        "The rooftop garden is priced as the extensive green-roof build-up. "
                        "Other roof finishes are not substituted while that request stays on. "
                        "Supplier information unavailable."
                    ),
                }
            )
            continue

        trials = []
        for option in by_category(field):
            if option["id"] == current_id:
                continue
            trial_spec = spec.model_copy(
                update={"materials": spec.materials.model_copy(update={field: option["id"]})}
            )
            metrics = analyze(trial_spec, detailed=False)
            cost_delta = metrics["cost"]["total"] - baseline["cost"]["total"]
            carbon_delta = metrics["carbon"]["total_kgco2e"] - baseline["carbon"]["total_kgco2e"]
            thermal_delta = metrics["thermal"]["q_conduction_w"] - baseline["thermal"]["q_conduction_w"]
            improves_cost = cost_delta < -1
            improves_carbon = carbon_delta < -1
            if improves_cost and improves_carbon:
                verdict = "For this design it lowers both estimated cost and embodied carbon."
            elif improves_carbon and not improves_cost:
                verdict = "Embodied carbon falls and estimated cost rises. It is not automatically preferable."
            elif improves_cost and not improves_carbon:
                verdict = "Estimated cost falls and embodied carbon rises. It is not the lower-carbon option."
            else:
                verdict = "For this design it does not reduce estimated cost or embodied carbon."

            caveat = "Same functional category in the demo dataset. This is not a structural approval or a product certification."
            if field == "steel":
                caveat = (
                    "Same reinforcement role in the quantity model only. "
                    "Changing the steel route does not replace engineering specification."
                )

            explanation = (
                f"{option['name']} replaces {current['name']}. "
                f"Whole-building cost changes by {_money(cost_delta)} "
                f"to ₹{metrics['cost']['total']:,.0f}. "
                f"Embodied carbon changes by {_carbon(carbon_delta)} "
                f"to {metrics['carbon']['total_kgco2e']:,.0f} kgCO₂e. "
                f"Conduction changes by {thermal_delta:,.0f} W. "
                f"{verdict} {caveat} "
                f"Unit price ₹{option['price_per_unit']:g}/{option['unit']} versus "
                f"₹{current['price_per_unit']:g}/{current['unit']}. "
                f"Emission factor {option['carbon_kgco2e_per_unit']:g} versus "
                f"{current['carbon_kgco2e_per_unit']:g} kgCO₂e per {option['unit']}. "
                "Supplier information unavailable. "
                f"{option['data_provenance']}"
            )
            trials.append(
                {
                    "material_id": option["id"],
                    "name": option["name"],
                    "unit": option["unit"],
                    "price_per_unit": option["price_per_unit"],
                    "carbon_factor": option["carbon_kgco2e_per_unit"],
                    "cost_delta": round(cost_delta, 2),
                    "carbon_delta_kgco2e": round(carbon_delta, 3),
                    "thermal_delta_w": round(thermal_delta, 2),
                    "improves_cost": improves_cost,
                    "improves_carbon": improves_carbon,
                    "meets_category": True,
                    "supplier": "Supplier information unavailable",
                    "verified": False,
                    "explanation": explanation,
                    "_carbon": carbon_delta,
                    "_cost": cost_delta,
                }
            )

        chosen = []
        if trials:
            lowest_carbon = min(trials, key=lambda item: (item["_carbon"], item["_cost"]))
            lowest_cost = min(trials, key=lambda item: (item["_cost"], item["_carbon"]))
            chosen.append(lowest_carbon)
            if lowest_cost["material_id"] != lowest_carbon["material_id"]:
                chosen.append(lowest_cost)

        for item in chosen:
            item.pop("_carbon", None)
            item.pop("_cost", None)

        groups.append(
            {
                "parameter": field,
                "current_id": current_id,
                "current_name": current["name"],
                "supplier": "Supplier information unavailable",
                "verified": False,
                "engineering_spec": advisories.get(field, {}).get("spec_name"),
                "advisory_headline": advisories.get(field, {}).get("headline"),
                "advisory_detail": advisories.get(field, {}).get("detail"),
                "alternatives": chosen,
            }
        )

    return {
        "verified": False,
        "supplier_status": "Supplier information unavailable",
        "note": (
            "Alternatives are other records in the same dataset category. "
            "Deltas come from rerunning the quantity, cost, carbon and thermal calculations. "
            "The language model does not invent these figures."
        ),
        "groups": groups,
    }
