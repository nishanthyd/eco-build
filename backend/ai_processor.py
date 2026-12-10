"""Turn a plain-language brief or 2D floorplan image into a validated BuildingSpec.

Dual-AI pipeline:
- Pipeline A: Google Gemini Vision parses uploaded 2D floorplan images into spatial JSON.
- Pipeline B: Groq LLM (or Gemini / universal deterministic typology engine) refines
  any architectural typology (katcha, courtyard/Thotti Mane, aframe, modern/duplex) into
  parametric rooms[] and buildingSpec. Cost, carbon, quantities, and thermal numbers are
  NEVER taken from any LLM; they are always computed by the mathematical engine.
"""

from __future__ import annotations

import json
import os
import re
from typing import Any

import httpx

from backend.materials_data import material_map
from backend.models import BuildingSpec, MaterialSelection, RoomSpec, WingSpec
from backend.p5_synthesizer import _default_rooms_for_spec, synthesize_p5_code
from backend.sustainability_audit import build_material_advisories

WORD_NUMBERS = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
}

SYSTEM_PROMPT = """You convert ANY building description into structured JSON for an architectural engineering app.
Classify the architectural typology accurately:
- typology: "katcha" (mud/thatch/rammed-earth/bamboo/hut), "courtyard" (Thotti Mane/Nalukettu/central courtyard), "aframe" (A-frame/cabin/chalet/gable), or "modern" (modern/contemporary/duplex/villa/bungalow).
Return one JSON object and nothing else.
Use null for anything the user did not state.
Do not calculate cost, carbon, material quantities, heat transfer, or areas.
Do not invent supplier names.
Allowed building_type: residential, mixed_use.
floors must be an integer from 1 to 3 or null.
budget is rupees as a number, or null. 1 lakh = 100000, 1 crore = 10000000.
Material ids, or null:
cement: opc, ppc, blended_psc
blocks: clay_brick, flyash_brick, aac_block
steel: conventional_steel, recycled_steel
insulation: insulation_none, mineral_wool, cellulose
roofing: rcc_finish, reflective_membrane, green_roof_system
glass: single_glazed, double_glazed
Typology-matched sustainable material rules (when user asks for sustainable/eco or leaves materials unspecified):
- modern (2-3F): blended_psc (PSC IS 455 / LC3 plaster) or ppc, aac_block (thin-bed mortar), recycled_steel (EAF Fe-550D), mineral_wool, double_glazed (Low-E DGU, SHGC < 0.28).
- courtyard / Thotti Mane (1-2F): ppc (Composite/PPC footings + Surkhi-Lime mortar), clay_brick (Local Laterite/CSEB), recycled_steel, mineral_wool, double_glazed.
- katcha (1F): blended_psc (5-7% stabilised soil-lime/geopolymer binder proxy), clay_brick (cob/rammed earth), recycled_steel, cellulose, single_glazed.
- aframe: ppc (pier footings), aac_block, recycled_steel, cellulose (wood-fibre panels + glulam), double_glazed.
Set rainwater_harvesting and solar_pv booleans true for green briefs; add concise non-numerical material/eco notes in engineering_notes.
Schema:
{
  "name": null,
  "typology": "modern | courtyard | katcha | aframe",
  "footprintShape": "rectangle | L-shape | U-shape | T-shape | courtyard",
  "wings": [
    {"x": 0, "z": -2.5, "widthM": 12, "depthM": 5, "floors": 2, "roofType": "Flat Slab"}
  ],
  "building_type": null,
  "style": "modern | traditional | minimal",
  "architectural_style": null,
  "floors": null,
  "lengthM": null,
  "widthM": null,
  "floor_height": null,
  "bedrooms": null,
  "bathrooms": null,
  "hasBalconies": null,
  "balcony_count": null,
  "hasRoofGarden": null,
  "front_garden": null,
  "has_central_courtyard": null,
  "hasRWH": null,
  "hasSolar": null,
  "roof_type": null,
  "budget": null,
  "priority": null,
  "interior_notes": null,
  "vaastuZones": {"NE": "Entrance & RWH Sump", "SE": "Kitchen & Solar", "SW": "Master Suite", "NW": "Guest & Vent", "Center": "Open Courtyard"},
  "vaastuScore": 88,
  "vaastuNotes": ["Plain-English Vaastu + daylight/heat-shielding badge note"],
  "climateAdvice": ["High-albedo SRI>78 cool roof or West-wall terracotta jaali passive cooling note"],
  "engineering_notes": ["Concise typology-matched binder, masonry, EAF steel, Low-E DGU, and finishes note"],
  "materials": {"cement": null, "blocks": null, "steel": null, "insulation": null, "roofing": null, "glass": null},
  "rooms": [
    {"id": "living_hall", "name": "Living Hall", "floor": 1, "type": "living", "x": -3.5, "z": 1.5, "widthM": 4.5, "depthM": 4.5, "furniture": ["L_sofa", "coffee_table", "rug"]}
  ]
}
Footprint instructions:
- Detect shape phrases ("L shape", "L-shaped", "U shape", "U-shaped", "T shape", "T-shaped", "courtyard").
- If L-shape/U-shape/T-shape, return wings[] composing the exact multi-wing layout in metres around (x=0, z=0), e.g. for L-shape: a wide rear wing plus a perpendicular side wing forming an L footprint with an outdoor patio in the inner corner.
"""

FLOORPLAN_VISION_PROMPT = """Analyze this architectural 2D floorplan image and extract its spatial layout into strict JSON.
Do NOT invent cost, carbon, or BOQ numbers.
Return ONLY valid JSON matching this schema:
{
  "buildingName": "string",
  "typology": "modern | courtyard | katcha | aframe",
  "architecturalStyle": "Modern | Heritage Thotti Mane | Courtyard Villa | Katcha Mud & Thatch | A-Frame Cabin | Contemporary",
  "floors": 1,
  "floorHeightMeters": 3.2,
  "plotDimensions": { "lengthM": 14, "widthM": 12 },
  "hasCentralCourtyard": false,
  "courtyard": { "x": 0, "z": 0, "widthM": 3.5, "depthM": 3.2 },
  "roofType": "Flat Slab with Rooftop Garden | Sloped Mangalore Tiled | Sloped Thatch & Bamboo | Steep Gable",
  "rooms": [
    {
      "id": "living_hall",
      "name": "Living Hall",
      "floor": 1,
      "type": "living | kitchen | dining | bedroom | bathroom | courtyard | verandah | puja | study",
      "x": -3.2,
      "z": 1.2,
      "widthM": 4.5,
      "depthM": 4.5,
      "doors": [{ "wall": "front", "offset": 0 }],
      "windows": [{ "wall": "left", "offset": 0 }],
      "furniture": ["L_sofa", "coffee_table", "rug", "standing_lamp"]
    }
  ],
  "sustainabilityFeatures": ["rainwater_harvesting", "solar_pv", "aac_blocks"]
}
Coordinate convention: (x=0, z=0) is the building center in metres; -lengthM/2 <= x <= lengthM/2 and -widthM/2 <= z <= widthM/2.
"""


def _words_or_digits() -> str:
    return r"(\d+(?:\.\d+)?|" + "|".join(WORD_NUMBERS) + r")"


def _as_number(token: str) -> float:
    token = token.lower()
    if token in WORD_NUMBERS:
        return float(WORD_NUMBERS[token])
    return float(token)


def _find_count(text: str, nouns: str) -> float | None:
    match = re.search(_words_or_digits() + r"\s*[- ]?\s*(?:" + nouns + r")\b", text)
    if not match:
        return None
    return _as_number(match.group(1))


def _parse_budget(text: str) -> float | None:
    unit_match = re.search(
        r"([0-9][0-9,]*(?:\.[0-9]+)?)\s*(crores|crore|cr|lakhs|lakh|lacs|lac)\b",
        text,
    )
    if unit_match:
        value = float(unit_match.group(1).replace(",", ""))
        unit = unit_match.group(2)
        if unit.startswith("cr") or unit.startswith("crore"):
            return value * 10_000_000
        return value * 100_000
    keyword = re.search(
        r"(?:budget|cost limit)[^\d]{0,32}(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\b",
        text,
    )
    if keyword:
        value = float(keyword.group(1).replace(",", ""))
        if value >= 10_000:
            return value
    symbol = re.search(r"(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]+)?)\b", text)
    if symbol:
        value = float(symbol.group(1).replace(",", ""))
        if value >= 10_000:
            return value
    return None


def _clamp(value: float, low: float, high: float, label: str, notes: list[str]) -> float:
    if value < low:
        notes.append(f"{label} was raised to the minimum of {low:g}.")
        return low
    if value > high:
        notes.append(f"{label} was capped at {high:g} for this prototype.")
        return high
    return value


def _detect_typology(text: str) -> str:
    if any(k in text for k in ("katcha", "kachcha", "kutcha", "mud house", "mud hut", "thatch", "rammed earth", "bamboo house", "chabutra", "chulha")):
        return "katcha"
    if any(k in text for k in ("a-frame", "a frame", "cabin", "chalet", "gable", "pitched roof", "loft")):
        return "aframe"
    if any(k in text for k in ("thotti", "nalukettu", "nadumuttam", "central courtyard", "open courtyard", "verandah", "jagali", "mangalore")):
        return "courtyard"
    return "modern"


def _detect_footprint_shape(text: str, typology: str) -> str:
    if re.search(r"\bl[- ]?shape|\bl[- ]?plan\b", text):
        return "L-shape"
    if re.search(r"\bu[- ]?shape|\bu[- ]?plan\b", text):
        return "U-shape"
    if re.search(r"\bt[- ]?shape|\bt[- ]?plan\b", text):
        return "T-shape"
    if typology == "courtyard" or re.search(r"\bcourtyard\b", text):
        return "courtyard"
    return "rectangle"


def build_default_wings(
    footprint_shape: str,
    length: float,
    width: float,
    floors: int,
    roof_type: str,
) -> list[dict]:
    W = round(float(length), 2)
    D = round(float(width), 2)
    f = int(floors)
    if footprint_shape == "L-shape":
        d_main = round(max(4.4, D * 0.48), 2)
        w_side = round(max(4.4, W * 0.45), 2)
        d_side = round(max(4.0, D - d_main), 2)
        return [
            {
                "x": 0.0,
                "z": round(-D / 2 + d_main / 2, 2),
                "widthM": W,
                "depthM": d_main,
                "floors": f,
                "roofType": roof_type,
            },
            {
                "x": round(-W / 2 + w_side / 2, 2),
                "z": round(-D / 2 + d_main + d_side / 2, 2),
                "widthM": w_side,
                "depthM": d_side,
                "floors": f,
                "roofType": roof_type,
            },
        ]
    if footprint_shape == "U-shape":
        d_spine = round(max(4.2, D * 0.40), 2)
        w_arm = round(max(3.6, W * 0.30), 2)
        d_arm = round(max(4.0, D - d_spine), 2)
        z_arm = round(-D / 2 + d_spine + d_arm / 2, 2)
        return [
            {
                "x": 0.0,
                "z": round(-D / 2 + d_spine / 2, 2),
                "widthM": W,
                "depthM": d_spine,
                "floors": f,
                "roofType": roof_type,
            },
            {
                "x": round(-W / 2 + w_arm / 2, 2),
                "z": z_arm,
                "widthM": w_arm,
                "depthM": d_arm,
                "floors": f,
                "roofType": roof_type,
            },
            {
                "x": round(W / 2 - w_arm / 2, 2),
                "z": z_arm,
                "widthM": w_arm,
                "depthM": d_arm,
                "floors": f,
                "roofType": roof_type,
            },
        ]
    if footprint_shape == "T-shape":
        d_top = round(max(4.4, D * 0.45), 2)
        w_stem = round(max(4.4, W * 0.44), 2)
        d_stem = round(max(4.0, D - d_top), 2)
        return [
            {
                "x": 0.0,
                "z": round(-D / 2 + d_top / 2, 2),
                "widthM": W,
                "depthM": d_top,
                "floors": f,
                "roofType": roof_type,
            },
            {
                "x": 0.0,
                "z": round(-D / 2 + d_top + d_stem / 2, 2),
                "widthM": w_stem,
                "depthM": d_stem,
                "floors": f,
                "roofType": roof_type,
            },
        ]
    return [
        {
            "x": 0.0,
            "z": 0.0,
            "widthM": W,
            "depthM": D,
            "floors": f,
            "roofType": roof_type,
        }
    ]


def fallback_parse(brief: str) -> dict:
    text = brief.lower().replace("₹", " rs ")
    notes: list[str] = []
    missing: list[str] = []
    assumptions: list[str] = []

    typology = _detect_typology(text)
    footprint_shape = _detect_footprint_shape(text, typology)

    floors_raw = _find_count(text, r"storeys|storey|stories|story|floors|floor")
    beds_raw = _find_count(text, r"bedrooms|bedroom|beds|bed")
    baths_raw = _find_count(text, r"bathrooms|bathroom|baths|bath")
    balcony_raw = _find_count(text, r"balconies|balcony")
    bhk_match = re.search(r"(\d+)\s*bhk\b", text)
    if bhk_match and beds_raw is None:
        beds_raw = float(bhk_match.group(1))
        if floors_raw is None:
            floors_raw = 1.0
    if "duplex" in text and floors_raw is None:
        floors_raw = 2.0
    budget = _parse_budget(text)

    plan_m = re.search(
        r"(\d+(?:\.\d+)?)\s*(?:m|meter|metre)s?\s*(?:x|×|by)\s*(\d+(?:\.\d+)?)\s*(?:m|meter|metre)s?\b",
        text,
    )
    plan_ft = re.search(
        r"(\d+(?:\.\d+)?)\s*(?:ft|feet)?\s*(?:x|×|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet)\b",
        text,
    )
    plan_bare = re.search(
        r"(\d+(?:\.\d+)?)\s*(?:x|×|by)\s*(\d+(?:\.\d+)?)",
        text,
    )
    plan = plan_m or plan_ft or plan_bare
    plan_is_ft = plan is plan_ft and plan_m is None
    length_lock = plan is not None
    width_lock = plan is not None

    sustainable = re.search(r"sustainab|low[- ]carbon|eco-friendly|eco friendly|green", text) is not None

    if typology == "katcha":
        materials = {
            "cement": "blended_psc",
            "blocks": "clay_brick",
            "steel": "recycled_steel",
            "insulation": "cellulose",
            "roofing": "rcc_finish",
            "glass": "single_glazed",
        }
        assumptions.append("Katcha vernacular typology uses earthen/clay masonry, natural cellulose insulation, and sloped thatch roof geometry.")
    elif typology == "aframe":
        materials = {
            "cement": "ppc",
            "blocks": "aac_block",
            "steel": "recycled_steel",
            "insulation": "cellulose",
            "roofing": "reflective_membrane",
            "glass": "double_glazed",
        }
        assumptions.append("A-Frame cabin pairs PSC/PPC pier footings with dry FSC glulam timber, wood-fibre insulation, and Low-E DGU.")
    elif typology == "courtyard":
        materials = {
            "cement": "ppc",
            "blocks": "clay_brick" if "aac" not in text else "aac_block",
            "steel": "recycled_steel",
            "insulation": "mineral_wool",
            "roofing": "reflective_membrane",
            "glass": "double_glazed",
        }
        assumptions.append("Thotti Mane pairs Composite/PPC footings & Surkhi-Lime mortar with Laterite/CSEB masonry and Mangalore tiles.")
    elif sustainable:
        materials = {
            "cement": "blended_psc",
            "blocks": "aac_block",
            "steel": "recycled_steel",
            "insulation": "mineral_wool",
            "roofing": "reflective_membrane",
            "glass": "double_glazed",
        }
        assumptions.append("Eco-villa defaults use PSC/LC3 low-carbon cement, AAC blocks, EAF recycled Fe-550D steel, and Low-E DGU.")
    else:
        materials = {
            "cement": "opc",
            "blocks": "clay_brick",
            "steel": "conventional_steel",
            "insulation": "insulation_none",
            "roofing": "rcc_finish",
            "glass": "single_glazed",
        }

    if re.search(r"\bppc\b", text):
        materials["cement"] = "ppc"
    if re.search(r"\bopc\b|ordinary portland", text):
        materials["cement"] = "opc"
    if "blended" in text or "slag cement" in text or "ggbs" in text:
        materials["cement"] = "blended_psc"
    if "aac" in text:
        materials["blocks"] = "aac_block"
    if "fly ash" in text or "flyash" in text or "fly-ash" in text:
        materials["blocks"] = "flyash_brick"
    if re.search(r"clay brick|brick|laterite", text) and "aac" not in text:
        materials["blocks"] = "clay_brick"
    if "recycled steel" in text or "recycled reinforcement" in text:
        materials["steel"] = "recycled_steel"
    if "conventional steel" in text:
        materials["steel"] = "conventional_steel"
    if "cellulose" in text:
        materials["insulation"] = "cellulose"
    if "mineral wool" in text or "rockwool" in text:
        materials["insulation"] = "mineral_wool"
    if "no insulation" in text or "without insulation" in text:
        materials["insulation"] = "insulation_none"
    if "double glaz" in text:
        materials["glass"] = "double_glazed"
    if "single glaz" in text:
        materials["glass"] = "single_glazed"

    rooftop = re.search(r"(roof\s*top|rooftop|terrace)\s+garden", text) is not None
    front = re.search(r"front\s+(garden|yard)", text) is not None
    if "garden" in text and "front" in text:
        front = True
    if re.search(r"\bgarden\b", text) and not rooftop and not front:
        front = True
        assumptions.append("A garden was mentioned without a location, so it was read as a front garden.")
    if rooftop:
        materials["roofing"] = "green_roof_system"
        assumptions.append("A rooftop garden uses the extensive green-roof build-up in the quantity model.")

    locks: dict[str, bool] = {}
    if floors_raw is None:
        floors = 1 if typology in {"katcha", "courtyard", "aframe"} else 2
        missing.append("floors")
        assumptions.append(f"Floors were not stated, so the default is {floors}.")
    else:
        floors = int(_clamp(floors_raw, 1, 3, "Floors", notes))
        locks["floors"] = True

    if beds_raw is None:
        bedrooms = 1 if typology == "katcha" else (2 if typology in {"courtyard", "aframe"} else (3 if floors >= 2 else 2))
        missing.append("bedrooms")
        assumptions.append(f"Bedrooms were not stated, so the default is {bedrooms}.")
    else:
        bedrooms = int(_clamp(beds_raw, 1, 8, "Bedrooms", notes))
        locks["bedrooms"] = True

    if baths_raw is None:
        bathrooms = 1 if typology == "katcha" else (max(1, bedrooms - 1) if bedrooms > 1 else 1)
        missing.append("bathrooms")
        assumptions.append(f"Bathrooms were not stated, so the default is {bathrooms}.")
    else:
        bathrooms = int(_clamp(baths_raw, 1, 8, "Bathrooms", notes))
        locks["bathrooms"] = True

    balcony = re.search(r"\bbalcon", text) is not None
    if balcony:
        locks["balcony"] = True
        if balcony_raw is not None:
            balcony_count = int(_clamp(balcony_raw, 0, 6, "Balconies", notes))
        elif "each floor" in text or "balconies" in text:
            balcony_count = floors
        else:
            balcony_count = 1
    else:
        balcony_count = 0

    if length_lock and plan is not None:
        raw_l = float(plan.group(1))
        raw_w = float(plan.group(2))
        if plan_is_ft:
            raw_l = round(raw_l * 0.3048, 1)
            raw_w = round(raw_w * 0.3048, 1)
        length = _clamp(raw_l, 6.0, 30.0, "Length (m)", notes)
        width = _clamp(raw_w, 5.0, 24.0, "Width (m)", notes)
        locks["length"] = True
        locks["width"] = True
    else:
        if typology == "katcha":
            length, width = 8.0, 6.5
        elif typology == "aframe":
            length, width = 9.0, 7.0
        elif typology == "courtyard" or footprint_shape in {"L-shape", "U-shape", "T-shape"}:
            length, width = 14.0, 11.5
        else:
            length, width = 12.0, 9.0
        missing.extend(["length", "width"])
        assumptions.append(
            f"Plan dimensions were not stated. Starting footprint is {length:g} m × {width:g} m."
        )
    length = _clamp(length, 6, 30, "Length", notes)
    width = _clamp(width, 5, 24, "Width", notes)

    floor_height = 2.8 if typology == "katcha" else (3.4 if typology == "aframe" else (3.2 if typology == "courtyard" else 3.0))
    missing.append("floor_height")

    if budget is None:
        budget = 600_000 if typology == "katcha" else 3_500_000
        missing.append("budget")
        assumptions.append(f"No budget was stated, so ₹{budget:,.0f} is used until you edit it.")
    else:
        budget = _clamp(budget, 100_000, 500_000_000, "Budget", notes)
        locks["budget"] = True

    if rooftop:
        locks["rooftop_garden"] = True
    if front:
        locks["front_garden"] = True

    if re.search(r"lowest[- ]cost|cheapest|minimi[sz]e cost", text):
        priority = "cost"
    elif re.search(r"lowest[- ]carbon|minimi[sz]e carbon", text):
        priority = "carbon"
    elif re.search(r"thermal|insulation first|keep it cool", text):
        priority = "thermal"
    else:
        priority = "balanced"

    if typology == "katcha":
        style = "traditional"
        architectural_style = "Katcha Mud & Thatch"
        roof_type = "Sloped Thatch & Bamboo"
        name = "Katcha Mud & Thatch House"
    elif typology == "aframe":
        style = "modern"
        architectural_style = "A-Frame Timber Cabin"
        roof_type = "Steep Gable / A-Frame"
        name = "A-Frame Timber Cabin"
    elif typology == "courtyard":
        style = "traditional"
        architectural_style = "Kerala Nalukettu" if "nalukettu" in text else "Heritage Thotti Mane"
        roof_type = "Sloped Mangalore Tiled"
        name = architectural_style
    else:
        style = "traditional" if "traditional" in text else "modern"
        architectural_style = "Modern Duplex" if "duplex" in text else ("Contemporary Villa" if "villa" in text else "Modern")
        roof_type = "Flat Slab with Rooftop Garden" if rooftop else "Flat Slab"
        name = f"{floors}-storey {architectural_style.lower()}"

    building_type = "mixed_use" if "mixed use" in text or "mixed-use" in text else "residential"

    wings = build_default_wings(footprint_shape, length, width, floors, roof_type)

    spec = BuildingSpec(
        name=name,
        description=brief.strip(),
        building_type=building_type,
        floors=floors,
        length=length,
        width=width,
        floor_height=floor_height,
        bedrooms=bedrooms,
        bathrooms=bathrooms,
        balcony=balcony,
        balcony_count=balcony_count,
        rooftop_garden=rooftop,
        front_garden=front or typology == "katcha",
        has_central_courtyard=(typology == "courtyard"),
        footprintShape=footprint_shape,
        wings=[WingSpec.model_validate(w) for w in wings],
        rainwater_harvesting=typology != "katcha" or "rainwater" in text,
        solar_pv=typology not in {"katcha"} or "solar" in text,
        interior_notes="Chabutra verandah, charpai & clay chulha" if typology == "katcha" else ("Central courtyard & verandah" if typology == "courtyard" else ""),
        style=style,
        typology=typology,
        architectural_style=architectural_style,
        roof_type=roof_type,
        budget=budget,
        materials=MaterialSelection(**materials),
        priority=priority,
        locks=locks,
    )
    rooms = _default_rooms_for_spec(spec)
    spec = spec.model_copy(update={"rooms": [RoomSpec.model_validate(r) for r in rooms]})
    advisories = build_material_advisories(spec)
    smart_notes = [
        advisories["cement"]["headline"],
        advisories["blocks"]["headline"],
        advisories["steel"]["headline"],
        advisories["glazing"]["headline"],
        advisories["finishes"]["headline"],
    ]

    return {
        "spec": spec.model_dump(),
        "source": "fallback",
        "missing": missing,
        "assumptions": assumptions + smart_notes,
        "notes": notes,
        "warnings": [],
        "explanations": assumptions + notes + smart_notes,
    }


def _extract_json(text: str) -> dict:
    fenced = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.DOTALL)
    raw = fenced.group(1) if fenced else text
    start = raw.find("{")
    end = raw.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("The model did not return JSON.")
    parsed = json.loads(raw[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("The model JSON was not an object.")
    return parsed


def _ignored_model_math(payload: dict) -> bool:
    banned = {"cost", "carbon", "quantities", "thermal", "total_cost", "emissions", "price"}
    return any(key in payload for key in banned)


def resolve_keys(google_api_key: str | None = None, groq_api_key: str | None = None) -> tuple[str, str]:
    g_key = (
        (google_api_key or "").strip()
        or os.getenv("GOOGLE_API_KEY", "").strip()
        or os.getenv("GEMINI_API_KEY", "").strip()
    )
    q_key = (groq_api_key or "").strip() or os.getenv("GROQ_API_KEY", "").strip()
    return g_key, q_key


def _provider(google_api_key: str | None = None, groq_api_key: str | None = None) -> str | None:
    forced = os.getenv("AI_PROVIDER", "auto").strip().lower()
    if forced in {"off", "none", "fallback"} and not google_api_key and not groq_api_key:
        return None
    gemini, groq = resolve_keys(google_api_key, groq_api_key)
    if forced == "gemini":
        return "gemini" if gemini else None
    if forced == "groq":
        return "groq" if groq else None
    if groq:
        return "groq"
    if gemini:
        return "gemini"
    return None


def provider_name(google_api_key: str | None = None, groq_api_key: str | None = None) -> str:
    return _provider(google_api_key, groq_api_key) or "fallback"


async def _call_gemini(prompt: str, api_key: str, image_base64: str | None = None, mime_type: str = "image/png") -> str:
    models = [os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip(), "gemini-2.0-flash"]
    parts: list[dict[str, Any]] = [{"text": prompt}]
    if image_base64:
        clean_b64 = image_base64.split(",")[-1]
        parts.append({"inline_data": {"mime_type": mime_type, "data": clean_b64}})

    payload = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
    }
    last_exc: Exception | None = None
    async with httpx.AsyncClient(timeout=40) as client:
        for model in dict.fromkeys(models):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            try:
                response = await client.post(url, params={"key": api_key}, json=payload)
                response.raise_for_status()
                data = response.json()
                return data["candidates"][0]["content"]["parts"][0]["text"]
            except Exception as exc:
                last_exc = exc
                continue
    raise last_exc or RuntimeError("Gemini request failed")


async def _call_groq(brief: str, api_key: str, floorplan_json: dict | None = None) -> str:
    model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip()
    user_content = brief
    if floorplan_json:
        user_content += "\n\nExtracted Floorplan JSON:\n" + json.dumps(floorplan_json)
    payload = {
        "model": model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
        ],
    }
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json=payload,
        )
        response.raise_for_status()
        data = response.json()
    return data["choices"][0]["message"]["content"]


def _apply_gap(base: dict, payload: dict) -> dict:
    """Keep values already extracted from the brief. Fill missing fields and rooms."""
    spec = dict(base["spec"])
    warnings = list(base.get("warnings", []))
    notes = list(base.get("notes", []))
    assumptions = list(base.get("assumptions", []))
    missing = set(base.get("missing", []))

    if _ignored_model_math(payload):
        warnings.append("Numerical results from the language model were ignored.")

    catalog = material_map()
    raw_materials = payload.get("materials") if isinstance(payload.get("materials"), dict) else {}
    spec_materials = dict(spec.get("materials") or {})
    for field in ("cement", "blocks", "steel", "insulation", "roofing", "glass"):
        suggested = raw_materials.get(field)
        if suggested is None:
            continue
        record = catalog.get(str(suggested))
        if record is None or record["category"] != field:
            warnings.append(f"Ignored an unknown {field} id from the language model.")
        elif field in missing:
            spec_materials[field] = str(suggested)
    spec["materials"] = spec_materials

    if isinstance(payload.get("engineering_notes"), list):
        for note in payload["engineering_notes"][:5]:
            if isinstance(note, str) and note.strip():
                notes.append(note.strip()[:220])

    def take(field: str, value: Any) -> None:
        if value is None:
            return
        if field not in missing:
            return
        spec[field] = value
        missing.discard(field)
        assumptions.append(f"The AI model supplied {field}, and it passed validation.")

    if payload.get("name"):
        spec["name"] = str(payload["name"])[:100]
    if payload.get("typology") in {"modern", "courtyard", "katcha", "aframe"}:
        spec["typology"] = payload["typology"]
    if payload.get("style") in {"modern", "traditional", "minimal"}:
        spec["style"] = payload["style"]
    if payload.get("floors") is not None:
        take("floors", int(_clamp(float(payload["floors"]), 1, 3, "Floors", notes)))
    raw_len = payload.get("lengthM") if payload.get("lengthM") is not None else payload.get("length")
    if raw_len is not None:
        take("length", _clamp(float(raw_len), 6, 30, "Length", notes))
    raw_wid = payload.get("widthM") if payload.get("widthM") is not None else payload.get("width")
    if raw_wid is not None:
        take("width", _clamp(float(raw_wid), 5, 24, "Width", notes))
    if payload.get("floor_height") is not None:
        take("floor_height", _clamp(float(payload["floor_height"]), 2.7, 4.2, "Floor height", notes))
    if payload.get("bedrooms") is not None:
        take("bedrooms", int(_clamp(float(payload["bedrooms"]), 1, 8, "Bedrooms", notes)))
    if payload.get("bathrooms") is not None:
        take("bathrooms", int(_clamp(float(payload["bathrooms"]), 1, 8, "Bathrooms", notes)))
    if payload.get("budget") is not None:
        take("budget", _clamp(float(payload["budget"]), 100_000, 500_000_000, "Budget", notes))
    if payload.get("building_type") in {"residential", "mixed_use"}:
        take("building_type", payload["building_type"])
    if payload.get("architectural_style"):
        spec["architectural_style"] = str(payload["architectural_style"])[:60]
    if payload.get("has_central_courtyard") is not None:
        spec["has_central_courtyard"] = bool(payload["has_central_courtyard"])
    if payload.get("hasBalconies") is not None or payload.get("balcony") is not None:
        val = payload.get("hasBalconies") if payload.get("hasBalconies") is not None else payload.get("balcony")
        spec["balcony"] = bool(val)
    if payload.get("balcony_count") is not None:
        spec["balcony_count"] = int(_clamp(float(payload["balcony_count"]), 0, 6, "Balconies", notes))
    if payload.get("hasRoofGarden") is not None or payload.get("rooftop_garden") is not None:
        val = payload.get("hasRoofGarden") if payload.get("hasRoofGarden") is not None else payload.get("rooftop_garden")
        spec["rooftop_garden"] = bool(val)
    if payload.get("front_garden") is not None:
        spec["front_garden"] = bool(payload["front_garden"])
    if payload.get("hasSolar") is not None or payload.get("solar_pv") is not None:
        val = payload.get("hasSolar") if payload.get("hasSolar") is not None else payload.get("solar_pv")
        spec["solar_pv"] = bool(val)
    if payload.get("hasRWH") is not None or payload.get("rainwater_harvesting") is not None:
        val = payload.get("hasRWH") if payload.get("hasRWH") is not None else payload.get("rainwater_harvesting")
        spec["rainwater_harvesting"] = bool(val)
    if payload.get("roof_type"):
        spec["roof_type"] = str(payload["roof_type"])[:80]
    if payload.get("interior_notes"):
        spec["interior_notes"] = str(payload["interior_notes"])[:400]

    shape = payload.get("footprintShape")
    if shape in {"rectangle", "L-shape", "U-shape", "T-shape", "courtyard"}:
        spec["footprintShape"] = shape

    if isinstance(payload.get("wings"), list) and payload["wings"]:
        valid_wings = []
        for w in payload["wings"][:8]:
            if isinstance(w, dict):
                try:
                    valid_wings.append(WingSpec.model_validate(w).model_dump())
                except Exception:
                    continue
        if valid_wings:
            spec["wings"] = valid_wings
    elif shape in {"rectangle", "L-shape", "U-shape", "T-shape", "courtyard"}:
        spec["wings"] = build_default_wings(
            shape,
            spec.get("length", 12),
            spec.get("width", 9),
            spec.get("floors", 2),
            spec.get("roof_type", "Flat Slab"),
        )

    if isinstance(payload.get("rooms"), list) and payload["rooms"]:
        valid_rooms = []
        for r in payload["rooms"][:16]:
            if isinstance(r, dict):
                try:
                    valid_rooms.append(RoomSpec.model_validate(r).model_dump())
                except Exception:
                    continue
        if valid_rooms:
            spec["rooms"] = valid_rooms

    if isinstance(payload.get("vaastuZones"), dict):
        spec["vaastuZones"] = {
            str(k)[:24]: str(v)[:160]
            for k, v in payload["vaastuZones"].items()
            if isinstance(v, str) and v.strip()
        }
    if payload.get("vaastuScore") is not None:
        try:
            spec["vaastuScore"] = int(max(0, min(100, float(payload["vaastuScore"]))))
        except Exception:
            pass
    if isinstance(payload.get("vaastuNotes"), list):
        spec["vaastuNotes"] = [str(n)[:180] for n in payload["vaastuNotes"][:4] if isinstance(n, str) and n.strip()]
    if isinstance(payload.get("climateAdvice"), list):
        spec["climateAdvice"] = [str(n)[:180] for n in payload["climateAdvice"][:3] if isinstance(n, str) and n.strip()]

    validated = BuildingSpec.model_validate(spec)
    return {
        "spec": validated.model_dump(),
        "source": base.get("source", "fallback"),
        "missing": sorted(missing),
        "assumptions": assumptions,
        "notes": notes,
        "warnings": warnings,
        "explanations": assumptions + notes + warnings,
    }


def merge_model_output(fallback: dict, payload: dict) -> dict:
    merged = _apply_gap(fallback, payload)
    merged["source"] = fallback.get("source", "fallback")
    return merged


def _normalize_vision_floorplan(raw: dict) -> tuple[dict, BuildingSpec]:
    notes: list[str] = []
    plot = raw.get("plotDimensions") if isinstance(raw.get("plotDimensions"), dict) else {}
    length = _clamp(float(plot.get("lengthM") or 12.0), 6.0, 30.0, "Length", notes)
    width = _clamp(float(plot.get("widthM") or 10.0), 5.0, 24.0, "Width", notes)
    floors = int(_clamp(float(raw.get("floors") or 1), 1, 3, "Floors", notes))
    floor_h = _clamp(float(raw.get("floorHeightMeters") or 3.0), 2.7, 4.2, "Floor height", notes)
    arch_style = str(raw.get("architecturalStyle") or "Modern")
    has_courtyard = bool(raw.get("hasCentralCourtyard"))
    roof_type = str(raw.get("roofType") or "Flat Slab")
    rooftop_garden = "garden" in roof_type.lower()

    typology = raw.get("typology")
    if typology not in {"modern", "courtyard", "katcha", "aframe"}:
        typology = "courtyard" if has_courtyard else ("katcha" if "katcha" in arch_style.lower() else ("aframe" if "a-frame" in arch_style.lower() else "modern"))

    rooms_raw = raw.get("rooms") if isinstance(raw.get("rooms"), list) else []
    rooms: list[RoomSpec] = []
    for r in rooms_raw[:20]:
        if isinstance(r, dict):
            try:
                rooms.append(RoomSpec.model_validate(r))
            except Exception:
                continue

    bedrooms = sum(1 for r in rooms if "bed" in r.type.lower() or "bed" in r.name.lower()) or 2
    bathrooms = sum(1 for r in rooms if "bath" in r.type.lower() or "toilet" in r.name.lower()) or 1
    style = "traditional" if (has_courtyard or typology in {"courtyard", "katcha"} or "mangalore" in roof_type.lower()) else "modern"

    features = [str(f) for f in (raw.get("sustainabilityFeatures") or [])]
    spec = BuildingSpec(
        name=str(raw.get("buildingName") or "Floorplan Design")[:100],
        floors=floors,
        length=length,
        width=width,
        floor_height=floor_h,
        bedrooms=min(8, max(1, bedrooms)),
        bathrooms=min(8, max(1, bathrooms)),
        rooftop_garden=rooftop_garden,
        has_central_courtyard=has_courtyard,
        courtyard=raw.get("courtyard") if isinstance(raw.get("courtyard"), dict) else None,
        style=style,
        typology=typology,
        architectural_style=arch_style,
        roof_type=roof_type,
        rooms=rooms,
        sustainability_features=features,
        rainwater_harvesting="rainwater_harvesting" in features or True,
        solar_pv="solar_pv" in features or True,
        materials=MaterialSelection(
            cement="ppc",
            blocks="aac_block" if "aac_blocks" in features else ("clay_brick" if style == "traditional" else "aac_block"),
            steel="recycled_steel",
            insulation="mineral_wool",
            roofing="green_roof_system" if rooftop_garden else "reflective_membrane",
            glass="double_glazed",
        ),
        locks={"length": True, "width": True},
    )
    return raw, spec


async def parse_floorplan_image(
    image_base64: str,
    mime_type: str = "image/png",
    brief: str = "",
    google_api_key: str | None = None,
) -> dict:
    g_key, _ = resolve_keys(google_api_key, None)
    if not g_key:
        return {
            "source": "demo_floorplan",
            "requires_api_key": True,
            "warning": "No GOOGLE_API_KEY configured. Open API Keys to add your Google AI Studio key for live Gemini Vision floorplan extraction.",
            "floorplan_json": None,
            "spec": None,
        }

    prompt = FLOORPLAN_VISION_PROMPT
    if brief.strip():
        prompt += f"\nAdditional user instructions:\n{brief.strip()}"

    raw_text = await _call_gemini(prompt, g_key, image_base64=image_base64, mime_type=mime_type)
    parsed = _extract_json(raw_text)
    floorplan_json, spec = _normalize_vision_floorplan(parsed)
    synth = synthesize_p5_code(spec)
    return {
        "source": "gemini_vision",
        "requires_api_key": False,
        "floorplan_json": floorplan_json,
        "spec": spec.model_dump(),
        "p5jsCode": synth["p5jsCode"],
        "lineByLineBreakdown": synth["lineByLineBreakdown"],
    }


async def parse_requirements(
    brief: str,
    floorplan_json: dict | None = None,
    google_api_key: str | None = None,
    groq_api_key: str | None = None,
) -> dict:
    fallback = fallback_parse(brief)
    if floorplan_json:
        _, fp_spec = _normalize_vision_floorplan(floorplan_json)
        fallback["spec"]["rooms"] = [r.model_dump() for r in fp_spec.rooms]
        fallback["spec"]["has_central_courtyard"] = fp_spec.has_central_courtyard
        fallback["spec"]["courtyard"] = fp_spec.courtyard
        fallback["spec"]["typology"] = fp_spec.typology
        if fp_spec.footprintShape != "rectangle":
            fallback["spec"]["footprintShape"] = fp_spec.footprintShape
            fallback["spec"]["wings"] = [w.model_dump() for w in fp_spec.wings]

    g_key, q_key = resolve_keys(google_api_key, groq_api_key)
    provider = _provider(google_api_key, groq_api_key)
    if provider is None:
        fallback["source"] = "fallback"
        validated = BuildingSpec.model_validate(fallback["spec"])
        synth = synthesize_p5_code(validated)
        fallback["p5jsCode"] = synth["p5jsCode"]
        fallback["lineByLineBreakdown"] = synth["lineByLineBreakdown"]
        return fallback

    try:
        if provider == "groq":
            raw_text = await _call_groq(brief, q_key, floorplan_json=floorplan_json)
        else:
            raw_text = await _call_gemini(SYSTEM_PROMPT + "\n\nBrief:\n" + brief, g_key)
        payload = _extract_json(raw_text)
        merged = merge_model_output(fallback, payload)
        merged["source"] = provider
        validated = BuildingSpec.model_validate(merged["spec"])
        synth = synthesize_p5_code(validated)
        merged["p5jsCode"] = synth["p5jsCode"]
        merged["lineByLineBreakdown"] = synth["lineByLineBreakdown"]
        return merged
    except Exception as exc:
        fallback["warnings"].append(
            f"The {provider} request failed ({exc.__class__.__name__}). The deterministic parser was used instead."
        )
        fallback["explanations"] = fallback["assumptions"] + fallback["notes"] + fallback["warnings"]
        fallback["source"] = "fallback"
        validated = BuildingSpec.model_validate(fallback["spec"])
        synth = synthesize_p5_code(validated)
        fallback["p5jsCode"] = synth["p5jsCode"]
        fallback["lineByLineBreakdown"] = synth["lineByLineBreakdown"]
        return fallback
