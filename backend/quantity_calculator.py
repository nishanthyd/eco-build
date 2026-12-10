"""Conceptual construction quantities.

These are allowances from geometry and mix rates, not a bar-bending schedule
or a certified bill of quantities.
"""

from __future__ import annotations

import math

from backend.materials_data import material_map, rates
from backend.models import BuildingSpec


def effective_roofing_id(spec: BuildingSpec) -> str:
    """A requested rooftop garden is priced as the green-roof build-up."""
    if spec.rooftop_garden:
        return "green_roof_system"
    return spec.materials.roofing


def compute_quantities(spec: BuildingSpec, geometry: dict) -> dict:
    rate = rates()
    catalog = material_map()
    block = catalog[spec.materials.blocks]
    props = block["properties"]

    slab_vol = geometry["slab_area_m2"] * rate["slab_thickness_m"]
    spacing = rate["column_spacing_m"]
    nx = math.ceil(spec.length / spacing) + 1
    nz = math.ceil(spec.width / spacing) + 1
    column_count = nx * nz
    column_height = spec.floor_height * spec.floors
    column_vol = (
        column_count
        * rate["column_width_m"]
        * rate["column_depth_m"]
        * column_height
    )
    beam_length = spec.floors * (2 * (spec.length + spec.width) + spec.length)
    beam_vol = beam_length * rate["beam_width_m"] * rate["beam_depth_m"]
    footing_vol = column_count * rate["pad_side_m"] * rate["pad_side_m"] * rate["pad_thickness_m"]
    rcc_volume = slab_vol + column_vol + beam_vol + footing_vol

    ext_thick = float(props["external_thickness_m"])
    int_thick = float(props["internal_thickness_m"])
    mortar_fraction = float(props["mortar_fraction"])
    wall_volume = (
        geometry["net_external_wall_m2"] * ext_thick
        + geometry["net_internal_wall_m2"] * int_thick
    )
    mortar_volume = wall_volume * mortar_fraction
    masonry_volume = max(0.0, wall_volume - mortar_volume)
    block_count = masonry_volume / float(props["unit_volume_m3"])

    plaster_area = (
        2 * geometry["net_external_wall_m2"]
        + 2 * geometry["net_internal_wall_m2"]
        + geometry["floor_area_m2"]
    )
    plaster_volume = plaster_area * rate["plaster_thickness_m"]

    cement_kg = (
        rcc_volume * rate["cement_kg_per_m3_concrete"]
        + mortar_volume * rate["mortar_cement_kg_per_m3"]
        + plaster_volume * rate["plaster_cement_kg_per_m3"]
    )
    sand_m3 = (
        rcc_volume * rate["sand_m3_per_m3_concrete"]
        + mortar_volume * rate["mortar_sand_m3_per_m3"]
        + plaster_volume * rate["plaster_sand_m3_per_m3"]
    )
    aggregate_m3 = rcc_volume * rate["aggregate_m3_per_m3_concrete"]
    steel_kg = rcc_volume * rate["steel_kg_per_m3_rcc"]
    # Net glazed pane area excludes sash/frame/mullion deductions (~58% of gross opening area)
    glass_m2 = geometry["glazing_area_m2"] * 0.58
    paint_l = plaster_area / rate["paint_m2_per_litre"]
    # Single roof footprint area (length * width), never multiplied by floors
    roof_m2 = min(float(geometry["roof_area_m2"]), float(spec.length) * float(spec.width))
    # Envelope insulation covers single roof footprint + West/South exterior wall exposure (50% perimeter)
    insulation_m2 = (
        0.0
        if spec.materials.insulation == "insulation_none"
        else (roof_m2 + 0.50 * float(geometry["net_external_wall_m2"]))
    )

    net = {
        spec.materials.cement: cement_kg,
        spec.materials.blocks: block_count,
        spec.materials.steel: steel_kg,
        "river_sand": sand_m3,
        "coarse_aggregate": aggregate_m3,
        spec.materials.glass: glass_m2,
        "interior_paint": paint_l,
        effective_roofing_id(spec): roof_m2,
    }
    if insulation_m2 > 0:
        net[spec.materials.insulation] = insulation_m2

    # Theme-linked sustainable interior finish BOQ quantities (Flooring, Wall Finish, Modular Joinery)
    theme_map = {
        "terracotta_cane": ("floor_terracotta_kota", "wall_clay_finish", "joinery_bamboo_cane"),
        "kota_lime": ("floor_kota_cool", "wall_breathable_limewash", "joinery_ash_eco"),
        "chettinad_athangudi": ("floor_athangudi", "wall_zero_voc_mineral", "joinery_reclaimed_teak"),
        "bamboo_terrazzo": ("floor_terrazzo", "wall_clay_finish", "joinery_bamboo_ply"),
    }
    floor_id, wall_id, joinery_id = theme_map.get(
        getattr(spec, "interior_theme", "terracotta_cane"),
        theme_map["terracotta_cane"],
    )
    f_ov = getattr(spec, "interior_floor_override", None)
    w_ov = getattr(spec, "interior_wall_override", None)
    j_ov = getattr(spec, "interior_joinery_override", None)
    if f_ov and f_ov in catalog:
        floor_id = f_ov
    if w_ov and w_ov in catalog:
        wall_id = w_ov
    if j_ov and j_ov in catalog:
        joinery_id = j_ov
    floor_sqft = float(geometry["floor_area_m2"]) * 10.7639 * 0.82
    wall_finish_sqft = float(geometry["net_internal_wall_m2"]) * 10.7639 * 0.65
    joinery_sqft = (spec.bedrooms * 32.0 + spec.bathrooms * 18.0 + spec.floors * 45.0)
    net[floor_id] = floor_sqft
    net[wall_id] = max(120.0, wall_finish_sqft)
    net[joinery_id] = joinery_sqft
    net["low_flow_water_fixtures" if getattr(spec, "water_smart", True) else "standard_water_fixtures"] = float(spec.bathrooms + 1)
    net["bldc_fans" if getattr(spec, "bldc_fans", False) else "standard_ceiling_fans"] = float(max(4, spec.bedrooms + spec.floors + 2))
    net["flush_doors"] = float(spec.bedrooms + spec.bathrooms)
    net["electrical_points"] = float(spec.bedrooms * 8 + spec.bathrooms * 4 + spec.floors * 10)
    net["plumbing_waterproofing"] = float(spec.bathrooms)

    items = []
    for material_id, quantity in net.items():
        if quantity <= 1e-9:
            continue
        record = catalog[material_id]
        items.append(
            {
                "material_id": material_id,
                "name": record["name"],
                "category": record["category"],
                "unit": record["unit"],
                "net": quantity,
                "waste_rate": float(record["waste_rate"]),
            }
        )

    return {
        "rcc_volume_m3": rcc_volume,
        "slab_volume_m3": slab_vol,
        "column_count": column_count,
        "column_volume_m3": column_vol,
        "beam_volume_m3": beam_vol,
        "footing_volume_m3": footing_vol,
        "wall_volume_m3": wall_volume,
        "mortar_volume_m3": mortar_volume,
        "plaster_area_m2": plaster_area,
        "plaster_volume_m3": plaster_volume,
        "items": items,
        "assumptions": [
            f"Concrete cement allowance {rate['cement_kg_per_m3_concrete']:g} kg/m³ (conceptual M20-type allowance, not a design mix).",
            f"Reinforcement allowance {rate['steel_kg_per_m3_rcc']:g} kg per m³ of the estimated RCC volume.",
            f"Slabs, including the roof slab, are {rate['slab_thickness_m']:g} m thick.",
            f"Columns are placed on a {rate['column_spacing_m']:g} m grid. This is not a structural design.",
            "Masonry count = (wall area × thickness × (1 − mortar fraction)) / unit volume.",
            "Plaster allowance is 12 mm on both faces of walls and on ceilings.",
            "A requested rooftop garden prices the roof finish as the extensive green-roof build-up.",
            "The front garden is drawn in the model and is not given a landscaping quantity.",
        ],
    }
