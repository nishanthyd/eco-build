"""Exhaustive multi-objective search over materials and unlocked dimensions.

The decision space is finite: material ids in the dataset, and a 1 m grid of
plan sizes down to the minimum when the user did not lock length or width.
Every objective is the output of the calculation engine. Nothing is scored
with an arbitrary sustainability index.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.spatial.distance import pdist

from backend.analysis import analyze
from backend.geometry import required_floor_area
from backend.materials_data import by_category, material_map
from backend.models import BuildingSpec, MaterialSelection

WEIGHTS = {
    "balanced": {"cost": 0.30, "carbon": 0.35, "thermal": 0.20, "waste": 0.15},
    "cost": {"cost": 0.70, "carbon": 0.10, "thermal": 0.10, "waste": 0.10},
    "carbon": {"cost": 0.10, "carbon": 0.70, "thermal": 0.10, "waste": 0.10},
    "thermal": {"cost": 0.10, "carbon": 0.10, "thermal": 0.70, "waste": 0.10},
    "waste": {"cost": 0.10, "carbon": 0.10, "thermal": 0.10, "waste": 0.70},
}


@dataclass
class Candidate:
    length: float
    width: float
    materials: dict
    cost: float
    carbon: float
    thermal: float
    waste: float
    floor_area: float

    def vector(self) -> list[float]:
        return [self.cost, self.carbon, self.thermal, self.waste]

    def key(self) -> tuple:
        mats = tuple(self.materials[name] for name in ("cement", "blocks", "steel", "insulation", "roofing", "glass"))
        return (round(self.length, 2), round(self.width, 2), mats)


def _axis(locked: bool, value: float, low: float) -> list[float]:
    if locked:
        return [round(float(value), 2)]
    values: list[float] = []
    current = float(low)
    upper = max(float(value), float(low))
    while current <= upper + 1e-9:
        values.append(round(current, 2))
        current += 1.0
    if round(float(value), 2) not in values:
        values.append(round(float(value), 2))
    return values


def _nondominated(points: np.ndarray) -> np.ndarray:
    """True where no other point is <= in every objective and < in one."""
    count = points.shape[0]
    keep = np.ones(count, dtype=bool)
    for index in range(count):
        if not keep[index]:
            continue
        diff = points - points[index]
        not_worse = np.all(diff <= 1e-6, axis=1)
        better = np.any(diff < -1e-6, axis=1)
        not_worse[index] = False
        if np.any(not_worse & better):
            keep[index] = False
    return keep


def _material_options(spec: BuildingSpec) -> dict[str, list[str]]:
    options = {category: [item["id"] for item in by_category(category)] for category in (
        "cement",
        "blocks",
        "steel",
        "insulation",
        "roofing",
        "glass",
    )}
    if spec.rooftop_garden:
        options["roofing"] = ["green_roof_system"]
    return options


def _as_spec(base: BuildingSpec, candidate: Candidate) -> BuildingSpec:
    return base.model_copy(
        update={
            "length": candidate.length,
            "width": candidate.width,
            "materials": MaterialSelection(**candidate.materials),
        }
    )


def _names(materials: dict) -> dict[str, str]:
    catalog = material_map()
    return {key: catalog[value]["name"] for key, value in materials.items()}


def _why(kind: str, base: BuildingSpec, candidate: Candidate, weights: dict | None) -> str:
    footprint = (
        f"The plan changes from {base.length:g} × {base.width:g} m "
        f"to {candidate.length:g} × {candidate.width:g} m."
        if abs(candidate.length - base.length) > 0.05 or abs(candidate.width - base.width) > 0.05
        else f"The plan stays {candidate.length:g} × {candidate.width:g} m."
    )
    kept = (
        f"It keeps {base.floors} floors, {base.bedrooms} bedrooms, "
        f"{base.bathrooms} bathrooms and the requested balcony and garden settings."
    )
    metrics = (
        f"Estimated cost ₹{candidate.cost:,.0f}, embodied carbon {candidate.carbon:,.0f} kgCO₂e, "
        f"conduction {candidate.thermal:,.0f} W at the stated temperature difference, "
        f"and material-waste cost ₹{candidate.waste:,.0f}."
    )
    if kind == "lowest_cost":
        lead = "Lowest construction cost among the feasible set."
    elif kind == "lowest_carbon":
        lead = "Lowest embodied carbon among the feasible set."
    else:
        weight_text = ", ".join(f"{name} {value:.0%}" for name, value in weights.items())
        lead = (
            "Lowest weighted score on the Pareto front. "
            f"Objectives are min-max normalised across feasible designs and weighted {weight_text}. "
            "A lower score is better."
        )
    return " ".join([lead, footprint, kept, metrics])


def _alternative(kind: str, label: str, base: BuildingSpec, candidate: Candidate, weights: dict | None) -> dict:
    spec = _as_spec(base, candidate)
    return {
        "id": kind,
        "label": label,
        "spec": spec.model_dump(),
        "weights": weights,
        "objectives": {
            "cost": round(candidate.cost, 2),
            "carbon_kgco2e": round(candidate.carbon, 3),
            "thermal_w": round(candidate.thermal, 2),
            "waste_cost": round(candidate.waste, 2),
        },
        "summary": {
            "floor_area_m2": round(candidate.floor_area, 2),
            "length": candidate.length,
            "width": candidate.width,
            "floors": base.floors,
            "bedrooms": base.bedrooms,
            "materials": _names(candidate.materials),
            "within_budget": candidate.cost <= base.budget + 1e-6,
        },
        "why": _why(kind, base, candidate, weights),
    }


def _pick_distinct(ranked: list[Candidate], taken: set[tuple]) -> Candidate | None:
    for candidate in ranked:
        if candidate.key() not in taken:
            return candidate
    return None


def optimise(spec: BuildingSpec) -> dict:
    required = required_floor_area(spec)
    options = _material_options(spec)
    lengths = _axis(bool(spec.locks.get("length")), spec.length, 6)
    widths = _axis(bool(spec.locks.get("width")), spec.width, 5)
    current = analyze(spec, detailed=False)

    candidates: list[Candidate] = []
    searched = 0
    for length in lengths:
        for width in widths:
            if length * width * spec.floors + 1e-6 < required:
                continue
            for cement in options["cement"]:
                for blocks in options["blocks"]:
                    for steel in options["steel"]:
                        for insulation in options["insulation"]:
                            for roofing in options["roofing"]:
                                for glass in options["glass"]:
                                    searched += 1
                                    materials = {
                                        "cement": cement,
                                        "blocks": blocks,
                                        "steel": steel,
                                        "insulation": insulation,
                                        "roofing": roofing,
                                        "glass": glass,
                                    }
                                    trial = spec.model_copy(
                                        update={
                                            "length": length,
                                            "width": width,
                                            "materials": MaterialSelection(**materials),
                                        }
                                    )
                                    metrics = analyze(trial, detailed=False)
                                    candidates.append(
                                        Candidate(
                                            length=length,
                                            width=width,
                                            materials=materials,
                                            cost=float(metrics["cost"]["total"]),
                                            carbon=float(metrics["carbon"]["total_kgco2e"]),
                                            thermal=float(metrics["thermal"]["q_conduction_w"]),
                                            waste=float(metrics["waste"]["waste_cost"]),
                                            floor_area=float(metrics["geometry"]["floor_area_m2"]),
                                        )
                                    )

    area_ok = len(candidates)
    feasible = [item for item in candidates if item.cost <= spec.budget + 1e-6]
    weights = WEIGHTS[spec.priority]

    if not candidates:
        return {
            "feasible": False,
            "searched": searched,
            "area_feasible": 0,
            "budget_feasible": 0,
            "pareto_count": 0,
            "required_floor_area_m2": round(required, 2),
            "current": _current_block(current),
            "alternatives": [],
            "pareto_front": [],
            "reason": (
                f"No plan on the search grid provides the required {required:.0f} m² "
                "while keeping the locked floor count and plan dimensions."
            ),
            "suggestions": [
                "Unlock or increase length and width. The room brief needs more floor area than the locked footprint can provide.",
                "Bedroom and floor counts were not reduced, because those are requirements rather than objectives.",
            ],
            "method": _method_note(),
        }

    if not feasible:
        cheapest = min(candidates, key=lambda item: (item.cost, item.carbon))
        gap = cheapest.cost - spec.budget
        return {
            "feasible": False,
            "searched": searched,
            "area_feasible": area_ok,
            "budget_feasible": 0,
            "pareto_count": 0,
            "required_floor_area_m2": round(required, 2),
            "current": _current_block(current),
            "alternatives": [],
            "pareto_front": [],
            "reason": (
                f"Every design that keeps {spec.floors} floors and at least {required:.0f} m² "
                f"costs more than the budget of ₹{spec.budget:,.0f}."
            ),
            "suggestions": [
                (
                    f"The lowest-cost area-feasible design on this grid is {cheapest.length:g} × {cheapest.width:g} m, "
                    f"{spec.floors} floors, at ₹{cheapest.cost:,.0f}. "
                    f"That is ₹{gap:,.0f} over the budget."
                ),
                "Raise the budget to at least that amount, or relax a locked requirement such as floor count. The optimiser does not drop bedrooms, floors, balconies or a requested garden to force a cheaper result.",
                "You can also lower the labour or contingency allowance if those percentages are higher than you intend. They are visible assumptions, not measured quotes.",
            ],
            "method": _method_note(),
        }

    matrix = np.array([item.vector() for item in feasible], dtype=float)
    front_mask = _nondominated(matrix)
    front = [item for item, keep in zip(feasible, front_mask) if keep]
    front_matrix = np.array([item.vector() for item in front], dtype=float)
    spacing = float(pdist(front_matrix).mean()) if len(front) > 1 else 0.0

    lows = matrix.min(axis=0)
    highs = matrix.max(axis=0)
    span = np.where(highs - lows < 1e-9, 1.0, highs - lows)
    weight_vector = np.array([weights["cost"], weights["carbon"], weights["thermal"], weights["waste"]])

    def score(item: Candidate) -> float:
        normal = (np.array(item.vector()) - lows) / span
        return float(normal @ weight_vector)

    by_cost = sorted(feasible, key=lambda item: (item.cost, item.carbon, item.thermal))
    by_carbon = sorted(feasible, key=lambda item: (item.carbon, item.cost, item.thermal))
    by_score = sorted(front, key=lambda item: (score(item), item.cost))

    taken: set[tuple] = set()
    lowest_cost = _pick_distinct(by_cost, taken)
    if lowest_cost is not None:
        taken.add(lowest_cost.key())
    lowest_carbon = _pick_distinct(by_carbon, taken)
    if lowest_carbon is not None:
        taken.add(lowest_carbon.key())
    balanced = _pick_distinct(by_score, taken)
    if balanced is None:
        balanced = _pick_distinct(sorted(feasible, key=score), taken)

    alternatives = []
    if lowest_cost is not None:
        alternatives.append(_alternative("lowest_cost", "Lowest cost", spec, lowest_cost, None))
    if lowest_carbon is not None:
        alternatives.append(_alternative("lowest_carbon", "Lowest carbon", spec, lowest_carbon, None))
    if balanced is not None:
        alternatives.append(_alternative("balanced", "Balanced", spec, balanced, weights))

    ordered_front = sorted(front, key=lambda item: item.cost)
    if len(ordered_front) > 12:
        indexes = np.linspace(0, len(ordered_front) - 1, 12).astype(int)
        ordered_front = [ordered_front[int(index)] for index in indexes]

    return {
        "feasible": True,
        "searched": searched,
        "area_feasible": area_ok,
        "budget_feasible": len(feasible),
        "pareto_count": len(front),
        "pareto_mean_spacing": round(spacing, 4),
        "required_floor_area_m2": round(required, 2),
        "normalisation": "Min-max across designs that meet the area and budget constraints.",
        "weights": weights,
        "current": _current_block(current),
        "alternatives": alternatives,
        "pareto_front": [
            {
                "cost": round(item.cost, 2),
                "carbon_kgco2e": round(item.carbon, 3),
                "thermal_w": round(item.thermal, 2),
                "waste_cost": round(item.waste, 2),
                "length": item.length,
                "width": item.width,
            }
            for item in ordered_front
        ],
        "reason": None,
        "suggestions": [],
        "method": _method_note(),
    }


def _current_block(metrics: dict) -> dict:
    return {
        "cost": metrics["cost"]["total"],
        "carbon_kgco2e": metrics["carbon"]["total_kgco2e"],
        "thermal_w": metrics["thermal"]["q_conduction_w"],
        "waste_cost": metrics["waste"]["waste_cost"],
        "within_budget": metrics["cost"]["within_budget"],
        "floor_area_m2": metrics["geometry"]["floor_area_m2"],
    }


def _method_note() -> str:
    return (
        "Enumeration of the discrete material catalogue and unlocked plan sizes. "
        "A point is Pareto-dominated when another feasible point is no worse on cost, "
        "carbon, conduction and waste cost, and strictly better on at least one. "
        "Mean spacing of the front uses SciPy pairwise distances on the raw objective vectors. "
        "The language model does not produce these numbers."
    )
