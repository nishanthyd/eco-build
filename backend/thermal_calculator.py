"""Simplified steady-state conduction estimate. Not an energy simulation."""

from __future__ import annotations

from backend.materials_data import dataset, material_map
from backend.models import BuildingSpec
from backend.quantity_calculator import effective_roofing_id


def _wall_u(block_id: str, insulation_id: str) -> float:
    table = dataset()["wall_u"]
    key = f"{block_id}|{insulation_id}"
    if key not in table:
        raise KeyError(f"No U-value for assembly {key}")
    return float(table[key])


def compute_thermal(spec: BuildingSpec, geometry: dict) -> dict:
    catalog = material_map()
    wall_u = _wall_u(spec.materials.blocks, spec.materials.insulation)
    roof = catalog[effective_roofing_id(spec)]
    glass = catalog[spec.materials.glass]
    roof_u = float(roof["properties"]["u_value"])
    glass_u = float(glass["properties"]["u_value"])
    shgc = float(glass["properties"]["shgc"])
    ground_u = float(dataset()["rates"]["ground_u"])
    door_u = float(dataset()["rates"]["main_door_u"])
    delta_t = spec.delta_t

    components = [
        {
            "id": "walls",
            "label": "External walls",
            "u": wall_u,
            "area_m2": geometry["net_external_wall_m2"],
        },
        {
            "id": "roof",
            "label": "Roof",
            "u": roof_u,
            "area_m2": geometry["roof_area_m2"],
        },
        {
            "id": "glazing",
            "label": "Windows and sliding doors",
            "u": glass_u,
            "area_m2": geometry["glazing_area_m2"],
        },
        {
            "id": "door",
            "label": "Entrance door",
            "u": door_u,
            "area_m2": geometry["main_door_area_m2"],
        },
        {
            "id": "ground",
            "label": "Ground slab",
            "u": ground_u,
            "area_m2": geometry["footprint_m2"],
        },
    ]
    q_total = 0.0
    detailed = []
    for component in components:
        q = component["u"] * component["area_m2"] * delta_t
        q_total += q
        detailed.append({**component, "q_watts": round(q, 2)})

    shade = 0.0
    if spec.balcony and spec.floors:
        shade = float(dataset()["rates"]["balcony_shade_fraction"]) * min(
            spec.balcony_count, spec.floors
        ) / spec.floors
    irradiance = float(dataset()["rates"]["solar_irradiance_w_m2"])
    solar = geometry["glazing_area_m2"] * shgc * irradiance * (1 - shade)
    daylight = (
        geometry["glazing_area_m2"] / geometry["floor_area_m2"]
        if geometry["floor_area_m2"]
        else 0.0
    )

    return {
        "q_conduction_w": round(q_total, 2),
        "delta_t_c": delta_t,
        "components": detailed,
        "formula": "Q = U × A × ΔT",
        "window_to_wall_ratio": round(geometry["window_to_wall_ratio"], 4),
        "target_wwr": round(geometry["target_wwr"], 4),
        "daylight_ratio": round(daylight, 4),
        "shade_fraction": round(shade, 4),
        "solar_gain_proxy_w": round(solar, 2),
        "label": "Simplified steady-state conduction estimate",
        "note": (
            "Q is a conduction rate at a fixed indoor-outdoor temperature difference. "
            "It is not annual electricity use, not a cooling-load calculation, and not "
            "a compliance energy model. Solar gain is reported separately and is not "
            "added into Q. Shading from balconies reduces only that solar proxy."
        ),
    }
