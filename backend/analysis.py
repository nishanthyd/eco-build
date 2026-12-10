"""Compose geometry, quantities, cost, carbon and thermal results."""

from __future__ import annotations

from backend.carbon_calculator import compute_carbon
from backend.cost_calculator import apply_waste_and_cost
from backend.geometry import compute_geometry
from backend.materials_data import dataset
from backend.models import BuildingSpec, MaterialSelection
from backend.quantity_calculator import compute_quantities, effective_roofing_id
from backend.sustainability_audit import compute_sustainability_audit
from backend.thermal_calculator import compute_thermal


def analyze(spec: BuildingSpec, detailed: bool = True) -> dict:
    geometry = compute_geometry(spec, detailed=detailed)
    quantities = compute_quantities(spec, geometry)
    cost = apply_waste_and_cost(spec, quantities["items"])
    if not detailed:
        carbon_total = 0.0
        from backend.materials_data import material_map

        catalog = material_map()
        for line in cost["lines"]:
            carbon_total += line["procurement"] * float(
                catalog[line["material_id"]]["carbon_kgco2e_per_unit"]
            )
        thermal = compute_thermal(spec, geometry)
        return {
            "geometry": {
                "floor_area_m2": geometry["floor_area_m2"],
                "required_floor_area_m2": geometry["required_floor_area_m2"],
                "meets_area_requirement": geometry["meets_area_requirement"],
                "volume_m3": geometry["volume_m3"],
            },
            "cost": {
                "total": cost["total"],
                "within_budget": cost["within_budget"],
                "material_total": cost["material_total"],
            },
            "carbon": {"total_kgco2e": round(carbon_total, 3)},
            "waste": {"waste_cost": cost["waste_cost"]},
            "thermal": {"q_conduction_w": thermal["q_conduction_w"]},
        }

    carbon = compute_carbon(cost, spec=spec)
    thermal = compute_thermal(spec, geometry)
    waste_lines = [
        {
            "material_id": line["material_id"],
            "name": line["name"],
            "unit": line["unit"],
            "waste_rate": line["waste_rate"],
            "waste": line["waste"],
            "waste_cost": round(line["waste"] * line["unit_price"], 2),
        }
        for line in cost["lines"]
    ]
    meta = dataset()["meta"]
    assumptions = [
        meta["disclaimer"],
        meta["provenance"],
        *quantities["assumptions"],
        cost["note"],
        carbon["note"],
        thermal["note"],
        (
            "Labour allowance is "
            f"{spec.labour_percent:.0%} of material cost. Contingency is "
            f"{spec.contingency_percent:.0%} of materials plus labour."
        ),
    ]
    if spec.rooftop_garden and spec.materials.roofing != effective_roofing_id(spec):
        assumptions.append(
            "The rooftop garden flag prices the roof as the green-roof build-up, "
            "even if another roof finish is selected in the form."
        )

    baseline_spec = spec.model_copy(
        update={
            "rooftop_garden": False,
            "materials": MaterialSelection(
                cement="opc",
                blocks="clay_brick",
                steel="conventional_steel",
                insulation="insulation_none",
                roofing="rcc_finish",
                glass="single_glazed",
            ),
        }
    )
    baseline_geom = compute_geometry(baseline_spec, detailed=False)
    baseline_qty = compute_quantities(baseline_spec, baseline_geom)
    baseline_cost = apply_waste_and_cost(baseline_spec, baseline_qty["items"])
    baseline_carbon = compute_carbon(baseline_cost)["total_kgco2e"]
    baseline_thermal = compute_thermal(baseline_spec, baseline_geom)

    sustainability_audit = compute_sustainability_audit(
        spec,
        geometry,
        cost,
        carbon,
        thermal,
        baseline_carbon_kgco2e=baseline_carbon,
        baseline_cost_total=baseline_cost["total"],
        baseline_q_conduction_w=baseline_thermal["q_conduction_w"],
    )

    public_geometry = {key: value for key, value in geometry.items() if key != "traces"}
    return {
        "spec": spec.model_dump(),
        "geometry": public_geometry,
        "traces": geometry["traces"],
        "quantities": {
            "rcc_volume_m3": round(quantities["rcc_volume_m3"], 3),
            "column_count": quantities["column_count"],
            "wall_volume_m3": round(quantities["wall_volume_m3"], 3),
            "mortar_volume_m3": round(quantities["mortar_volume_m3"], 3),
            "plaster_area_m2": round(quantities["plaster_area_m2"], 3),
            "items": cost["lines"],
        },
        "cost": {key: value for key, value in cost.items() if key != "lines"},
        "carbon": carbon,
        "waste": {
            "lines": waste_lines,
            "waste_cost": cost["waste_cost"],
            "formula": "Waste = net × waste rate; procurement = net × (1 + waste rate)",
            "note": "Waste is reported here and is already inside procurement cost and carbon. It is not added again.",
        },
        "thermal": thermal,
        "sustainability_audit": sustainability_audit,
        "assumptions": assumptions,
        "data_verified": False,
    }
