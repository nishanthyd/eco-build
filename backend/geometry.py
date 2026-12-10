"""Computational geometry for a rectangular building.

Areas are planning quantities derived from the validated building spec.
They are not measured from a structural model.
"""

from __future__ import annotations

import math

from backend.materials_data import rates
from backend.models import BuildingSpec


def required_floor_area(spec: BuildingSpec, rate: dict | None = None) -> float:
    """Minimum floor area implied by the room brief. Dimensions may be larger."""
    rate = rate or rates()
    return (
        spec.bedrooms * rate["min_room_area_bedroom_m2"]
        + spec.bathrooms * rate["min_room_area_bathroom_m2"]
        + rate["min_room_area_living_m2"]
        + rate["min_room_area_kitchen_m2"]
        + spec.floors * rate["circulation_m2_per_floor"]
    )


def balcony_width(spec: BuildingSpec, rate: dict) -> float:
    return min(rate["balcony_width_max_m"], spec.length * rate["balcony_width_ratio"])


def _trace(traces: list, detailed: bool, **item) -> None:
    if detailed:
        traces.append(item)


def compute_geometry(spec: BuildingSpec, detailed: bool = True) -> dict:
    rate = rates()
    length = spec.length
    width = spec.width
    floors = spec.floors
    height = spec.floor_height

    footprint = length * width
    floor_area = footprint * floors
    volume = footprint * height * floors
    perimeter = 2 * (length + width)
    gross_wall = perimeter * height * floors

    target_wwr = min(
        rate["window_to_wall_max"],
        rate["window_to_wall_base"] + rate["window_to_wall_per_bedroom"] * spec.bedrooms,
    )
    window_area = target_wwr * gross_wall
    sliding_count = spec.balcony_count if spec.balcony else 0
    sliding_area = sliding_count * rate["sliding_door_area_m2"]
    main_door = rate["main_door_area_m2"]
    cap = rate["opening_cap_fraction"] * gross_wall
    if window_area + sliding_area + main_door > cap:
        window_area = max(0.0, cap - sliding_area - main_door)
    openings = window_area + sliding_area + main_door
    net_external_wall = max(0.0, gross_wall - openings)

    rooms = spec.bedrooms + spec.bathrooms + 2
    rooms_per_floor = max(2, math.ceil(rooms / floors))
    spine = length * 0.85
    cross = max(0, rooms_per_floor - 1) * width * 0.55
    partition_length = (spine + cross) * floors
    internal_gross = partition_length * height
    internal_doors = spec.bedrooms + spec.bathrooms
    internal_openings = internal_doors * rate["internal_door_area_m2"]
    net_internal_wall = max(0.0, internal_gross - internal_openings)

    b_width = balcony_width(spec, rate)
    balcony_area = (spec.balcony_count if spec.balcony else 0) * rate["balcony_depth_m"] * b_width
    roof_area = footprint
    # Ground slab + a slab at every upper floor + roof slab.
    slab_count = floors + 1
    slab_area = footprint * slab_count + balcony_area

    glazing_area = window_area + sliding_area
    actual_wwr = glazing_area / gross_wall if gross_wall else 0.0

    traces: list[dict] = []
    _trace(
        traces,
        detailed,
        id="floor_area",
        label="Total floor area",
        formula="A = L × W × N",
        substitution=f"A = {length:g} × {width:g} × {floors}",
        value=round(floor_area, 3),
        unit="m²",
    )
    _trace(
        traces,
        detailed,
        id="volume",
        label="Building volume",
        formula="V = L × W × H × N",
        substitution=f"V = {length:g} × {width:g} × {height:g} × {floors}",
        value=round(volume, 3),
        unit="m³",
    )
    _trace(
        traces,
        detailed,
        id="external_wall",
        label="Net external wall area",
        formula="A_wall = P × H × N − windows − external doors",
        substitution=(
            f"A_wall = {perimeter:g} × {height:g} × {floors} − {openings:.2f}"
        ),
        value=round(net_external_wall, 3),
        unit="m²",
    )
    _trace(
        traces,
        detailed,
        id="internal_wall",
        label="Net internal partition area",
        formula="A_part = (0.85 L + 0.55 W × (rooms_per_floor − 1)) × N × H − door openings",
        substitution=(
            f"rooms/floor = {rooms_per_floor}, length of partitions = {partition_length:.2f} m"
        ),
        value=round(net_internal_wall, 3),
        unit="m²",
    )
    _trace(
        traces,
        detailed,
        id="balcony",
        label="Balcony area",
        formula="A_bal = count × depth × width",
        substitution=(
            f"A_bal = {spec.balcony_count if spec.balcony else 0:g} × "
            f"{rate['balcony_depth_m']:g} × {b_width:.2f}"
        ),
        value=round(balcony_area, 3),
        unit="m²",
    )
    _trace(
        traces,
        detailed,
        id="roof",
        label="Roof area",
        formula="A_roof = L × W",
        substitution=f"A_roof = {length:g} × {width:g}",
        value=round(roof_area, 3),
        unit="m²",
    )
    _trace(
        traces,
        detailed,
        id="required_area",
        label="Required floor area from the room brief",
        formula="A_min = 11·beds + 4.5·baths + 16 + 8 + 6·N",
        substitution="Bedroom, bathroom, living, kitchen and circulation allowances",
        value=round(required_floor_area(spec, rate), 3),
        unit="m²",
    )

    return {
        "footprint_m2": footprint,
        "floor_area_m2": floor_area,
        "volume_m3": volume,
        "perimeter_m": perimeter,
        "gross_external_wall_m2": gross_wall,
        "window_area_m2": window_area,
        "sliding_door_area_m2": sliding_area,
        "main_door_area_m2": main_door,
        "glazing_area_m2": glazing_area,
        "target_wwr": target_wwr,
        "window_to_wall_ratio": actual_wwr,
        "net_external_wall_m2": net_external_wall,
        "partition_length_m": partition_length,
        "net_internal_wall_m2": net_internal_wall,
        "balcony_width_m": b_width,
        "balcony_depth_m": rate["balcony_depth_m"],
        "balcony_area_m2": balcony_area,
        "roof_area_m2": roof_area,
        "slab_area_m2": slab_area,
        "slab_count": slab_count,
        "required_floor_area_m2": required_floor_area(spec, rate),
        "meets_area_requirement": floor_area + 1e-6 >= required_floor_area(spec, rate),
        "traces": traces,
    }
