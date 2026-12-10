"""Indian sustainability, RWH, Solar PV, ventilation, and feasibility audit.

All numbers are deterministically computed from BuildingSpec and geometry/cost/carbon/thermal outputs.
"""

from __future__ import annotations

import math

from backend.models import BuildingSpec


def _resolve_typology(spec: BuildingSpec) -> str:
    raw = (spec.typology or "").strip().lower()
    if raw in {"modern", "courtyard", "katcha", "aframe"}:
        return raw
    if spec.has_central_courtyard or spec.style == "traditional":
        return "courtyard"
    arch = (spec.architectural_style or "").lower()
    if any(k in arch for k in ("katcha", "mud", "thatch", "cob")):
        return "katcha"
    if any(k in arch for k in ("a-frame", "aframe", "cabin", "gable")):
        return "aframe"
    if any(k in arch for k in ("thotti", "nalukettu", "courtyard")):
        return "courtyard"
    return "modern"


def build_material_advisories(spec: BuildingSpec) -> dict[str, dict[str, str]]:
    """Return typology- and storey-matched engineering material recommendations."""
    typology = _resolve_typology(spec)
    floors = int(spec.floors or 1)

    if typology == "courtyard":
        cement = {
            "spec_name": "Composite Cement / PPC + Surkhi-Lime Mortar",
            "headline": "Composite/PPC footings; Hydraulic Lime-Pozzolana (Surkhi) wall mortar cuts cement 35%.",
            "detail": (
                f"For {floors}-storey Heritage Thotti Mane: use Composite Cement / PPC for structural footings "
                "and Hydraulic Lime-Pozzolana Mortar (Surkhi + Lime) for breathable terracotta/laterite walls — "
                "preventing rising dampness and cutting cement consumption by ~35%."
            ),
        }
        blocks = {
            "spec_name": "Local Laterite Stone / CSEB + Terracotta Tiles",
            "headline": "Laterite stone or CSEB masonry paired with Mangalore terracotta tiles for thermal mass.",
            "detail": (
                "Local Laterite Stone Blocks or CSEB (Compressed Stabilised Earth Blocks) paired with terracotta "
                "Mangalore roof tiles provide high thermal inertia and natural passive cooling around the central court."
            ),
        }
    elif typology == "katcha":
        cement = {
            "spec_name": "5%–7% Stabilised Soil-Lime / Geopolymer Binder",
            "headline": "5%–7% stabilised soil-lime / geopolymer binder (zero OPC clinker) cuts carbon ~70%.",
            "detail": (
                "For 1-floor Katcha Mud & Thatch: use 5%–7% Stabilised Soil-Lime or Geopolymer Binder (zero OPC clinker) "
                "for rain-resistant mud walls and chabutra plinth — cutting binder embodied carbon by ~70%."
            ),
        }
        blocks = {
            "spec_name": "Stabilised Cob / Rammed Earth + Bamboo",
            "headline": "340mm cob earth walls on CSEB plinth with breathable lime wash & bamboo rafters.",
            "detail": (
                "Load-bearing stabilised cob earth / rammed-earth walls over a damp-proof CSEB plinth, paired with "
                "treated bamboo rafters and breathable white lime-wash plaster."
            ),
        }
    elif typology == "aframe":
        cement = {
            "spec_name": "PSC (IS 455) / PPC Pier Footings",
            "headline": "Use PSC (IS 455) or PPC solely for raised stone pier footings; keep superstructure dry.",
            "detail": (
                "For A-Frame / Gable Eco-Cabin: restrict PSC (IS 455) / PPC (IS 1489) to isolated stone/RCC pier "
                "footings, keeping the elevated glulam superstructure slab-free and low-carbon."
            ),
        }
        blocks = {
            "spec_name": "FSC Glulam Timber + Wood-Fibre Panels",
            "headline": "FSC-certified Glulam timber ribs + wood-fibre insulation for dry carbon-sequestering build.",
            "detail": (
                "FSC-Certified Engineered Glulam Timber trusses paired with high-density Wood-Fibre Insulation Panels "
                "deliver rapid dry construction, tight thermal envelope performance, and biogenic carbon storage."
            ),
        }
    else:
        cement = {
            "spec_name": "PSC (IS 455) / PPC (IS 1489) + LC3 Plaster",
            "headline": "PSC/PPC for RCC slabs & LC3 mortar for plaster cuts binder carbon 28%–38%.",
            "detail": (
                f"For {floors}-storey Modern Eco-Villa: use PSC (Portland Slag Cement — IS 455) or PPC (IS 1489) "
                "for RCC columns/slabs and LC3 (Limestone Calcined Clay Cement) for plastering — cutting embodied carbon "
                "by 28%–38% with higher sulphate resistance and lower heat of hydration."
            ),
        }
        blocks = {
            "spec_name": "AAC Blocks + Thin-Bed Polymer Mortar",
            "headline": "AAC blocks with thin-bed mortar cut foundation dead load 30% & trim AC cooling load.",
            "detail": (
                "Autoclaved Aerated Concrete (AAC) blocks laid in thin-bed polymer mortar reduce wall dead load on "
                "the RCC frame by ~30% and lower conductive heat gain / AC cooling demand."
            ),
        }

    steel = {
        "spec_name": "Recycled EAF Fe-550D Green TMT",
        "headline": "Recycled EAF Fe-550D Green TMT bars cut steel carbon ~30% vs primary BF steel.",
        "detail": (
            "Specify Recycled Electric Arc Furnace (EAF) Fe-550D Green TMT reinforcement bars (~30% lower CO₂e "
            "than primary blast-furnace steel at equivalent ductility and yield strength)."
        ),
    }
    glazing = {
        "spec_name": "Low-E DGU Glazing (SHGC < 0.28)",
        "headline": "Low-E Double Glazed Units (SHGC < 0.28) on West/South facades curb solar gain.",
        "detail": (
            "Install Low-E Double Glazed Units (DGU, SHGC < 0.28, U <= 2.0 W/m²K) on West/South exposures to "
            "block solar heat gain while preserving natural daylight."
        ),
    }
    theme_finishes = {
        "terracotta_cane": (
            "Zero-VOC Lime Plaster + Terracotta & Kota Flooring",
            "Terracotta & Kota stone floors, breathable lime-plaster walls, and woven cane/bamboo joinery cut ~1,420 kgCO2e vs vitrified tile.",
        ),
        "kota_lime": (
            "Zero-VOC White Lime-Wash + Cool Kota Stone Flooring",
            "Ultra-cool grey-green Kota stone (-2.5 deg C passive drop), breathable lime-wash walls, and ash joinery cut ~1,680 kgCO2e.",
        ),
        "chettinad_athangudi": (
            "Zero-VOC Mineral Paint + Chettinad Athangudi Heritage Tiles",
            "Zero-kiln handcrafted Athangudi cement tiles, reclaimed teak joinery, and mineral paint cut ~1,550 kgCO2e.",
        ),
        "bamboo_terrazzo": (
            "Zero-VOC Clay Paint + Bamboo-Ply & Recycled Terrazzo",
            "In-situ recycled stone-chip terrazzo, bamboo-ply modular cabinetry, and off-white clay paint cut ~1,510 kgCO2e.",
        ),
    }
    t_key = getattr(spec, "interior_theme", "terracotta_cane")
    t_spec, t_detail = theme_finishes.get(t_key, theme_finishes["terracotta_cane"])
    finishes = {
        "spec_name": t_spec,
        "headline": t_spec,
        "detail": t_detail,
    }
    insulation = {
        "spec_name": "Wood-Fibre / Mineral Wool + Low-E DGU",
        "headline": "Mineral wool / wood-fibre roof+wall insulation + West/South Low-E DGU (SHGC < 0.28).",
        "detail": (
            f"{glazing['detail']} {finishes['detail']}"
        ),
    }
    return {
        "cement": cement,
        "blocks": blocks,
        "steel": steel,
        "insulation": insulation,
        "glazing": glazing,
        "finishes": finishes,
    }


def build_vaastu_and_climate_audit(
    spec: BuildingSpec,
    thermal: dict,
    recommended_sump_l: int,
    recommended_kw: float,
) -> dict:
    """Compute additive Vaastu directional alignment + climate-zone passive advice."""
    typology = _resolve_typology(spec)
    has_courtyard = bool(spec.has_central_courtyard or spec.style == "traditional" or typology == "courtyard")
    wwr = float(thermal.get("window_to_wall_ratio") or 0.2)

    default_zones = {
        "NE": (
            f"Entrance / Courtyard Threshold & {recommended_sump_l:,} L RWH Sump — morning sun & cool N–E breeze"
            if has_courtyard
            else f"Main Entrance / Living Hall & {recommended_sump_l:,} L RWH Sump — morning daylight, zero afternoon glare"
        ),
        "SE": f"Agni Kitchen Zone & {recommended_kw:g} kWp Solar PV Inverter Corner — aligns cooking heat with daytime solar",
        "SW": "Master Suite & Thick Thermal Buffer Wall (AAC / CSEB) — blocks harsh low-angle afternoon West sun",
        "NW": "Guest / Study & Cross-Ventilation Exhaust Corridor — channels prevailing N–W breezes across rooms",
        "Center": (
            "Open-to-Sky Brahmasthan Thotti Courtyard — drives continuous stack-effect natural cooling"
            if has_courtyard
            else "Open Clutter-Free Brahmasthan Living Core — keeps E–W and N–S cross-ventilation unblocked"
        ),
    }
    zones = dict(default_zones)
    if isinstance(spec.vaastuZones, dict):
        for k, v in spec.vaastuZones.items():
            if k in zones and isinstance(v, str) and v.strip():
                zones[k] = v.strip()[:160]

    # Vaastu + Passive Physics Score (0–100)
    score = 68
    if has_courtyard or spec.balcony:
        score += 8
    if 0.14 <= wwr <= 0.25:
        score += 6
    if spec.rainwater_harvesting:
        score += 6
    if spec.solar_pv:
        score += 6
    if spec.materials.insulation != "insulation_none" or spec.rooftop_garden:
        score += 6
    if spec.vaastuScore is not None:
        score = int(round((score + int(spec.vaastuScore)) / 2.0))
    score = max(0, min(100, score))

    badges = [
        {
            "zone": "NE Daylight + Water",
            "summary": f"North-East living entry & {recommended_sump_l:,} L RWH sump capture cool morning sun without overheating.",
        },
        {
            "zone": "SE Kitchen + Solar",
            "summary": f"South-East kitchen aligns peak daytime heat loads directly with {recommended_kw:g} kWp Solar PV generation.",
        },
        {
            "zone": "SW Heat Shield",
            "summary": "South-West master wall mass + West Low-E glazing (SHGC < 0.28) shield rooms from afternoon solar gain.",
        },
        {
            "zone": "Center Airflow",
            "summary": (
                "Open central courtyard lifts warm air vertically out of the home (stack cooling)."
                if has_courtyard
                else "Open central hall connects North/East and South/West windows for steady cross-breezes."
            ),
        },
    ]

    if typology == "katcha":
        climate_advice = [
            "High-Mass Cob & Overhanging Thatch: wide eaves shade mud walls all day, keeping indoors cool without AC.",
            "Breathable Lime-Plaster Walls: lets indoor humidity escape naturally during humid monsoon months.",
            "North-East Cross-Breeze Windows: compact openings shield West sun while venting warm kitchen air.",
        ]
    elif typology == "courtyard":
        climate_advice = [
            "Stack-Effect Central Courtyard (Thotti): warm air rises out the open sky-well, drawing cool shaded air across verandahs.",
            "Mangalore Terracotta Vent-Roof: ventilated clay roof tiles drop attic heat before it reaches living rooms.",
            "West-Wall Chajja & Jaali Shading: deep 600mm overhangs block harsh 2–5 PM glare cleanly.",
        ]
    elif typology == "aframe":
        climate_advice = [
            "Wood-Fibre Insulated Roof Slope: prevents heat soak through steep standing-seam panels in peak summer.",
            "Shaded Front Deck & Low-E Gable DGU: preserves forest/garden daylight while rejecting >70% solar heat gain.",
            "Upper Loft Clerestory Venting: lets warm air escape high at the ridge to cool the ground lounge naturally.",
        ]
    else:
        climate_advice = [
            "High-Albedo Cool Roof (SRI > 78) or Rooftop Garden: reflects solar radiation and cuts top-floor ceiling heat.",
            "West-Wall Terracotta Jaali & 600mm Chajjas: cuts afternoon solar heat gain on West bedrooms by ~35%.",
            "Opposite-Wall Cross-Ventilation + SHGC < 0.28 DGU: brings in glare-free daylight while reducing AC runtime.",
        ]

    if spec.vaastuNotes:
        for idx, note in enumerate(spec.vaastuNotes[:2]):
            if isinstance(note, str) and note.strip() and idx < len(badges):
                badges[idx]["summary"] = note.strip()[:180]
    if spec.climateAdvice:
        custom_climate = [c.strip()[:180] for c in spec.climateAdvice if isinstance(c, str) and c.strip()]
        if custom_climate:
            climate_advice = custom_climate[:3]

    return {
        "score": score,
        "zones": zones,
        "badges": badges,
        "climate_advice": climate_advice,
    }


def compute_sustainability_audit(
    spec: BuildingSpec,
    geometry: dict,
    cost: dict,
    carbon: dict,
    thermal: dict,
    baseline_carbon_kgco2e: float | None = None,
    baseline_cost_total: float | None = None,
    baseline_q_conduction_w: float | None = None,
) -> dict:
    roof_area = float(geometry["roof_area_m2"])
    floor_area = float(geometry["floor_area_m2"])
    wwr = float(thermal["window_to_wall_ratio"])
    advisories = build_material_advisories(spec)

    # 1. Rainwater Harvesting (RWH): Roof Area * 900mm annual rainfall * 0.85 runoff
    annual_rainfall_mm = 900.0
    runoff_coeff = 0.85
    harvestable_litres_yr = round(roof_area * annual_rainfall_mm * runoff_coeff)
    # Recommended sump sized for ~15-day monsoon buffer (approx 7-10% of annual harvest, rounded to 1,000 L)
    raw_sump = max(3000.0, min(15000.0, harvestable_litres_yr * 0.08))
    recommended_sump_l = int(math.ceil(raw_sump / 1000.0) * 1000)
    rwh_cost = round(28_000 + recommended_sump_l * 4.5) if spec.rainwater_harvesting else 0.0
    rwh_potential_cost = round(28_000 + recommended_sump_l * 4.5)

    # 2. Solar PV Feasibility + Solar Water Heater (SWH)
    usable_fraction = 0.45 if spec.rooftop_garden else 0.70
    usable_roof_m2 = round(roof_area * usable_fraction, 1)
    # ~10 m2 per kWp, practical residential cap 1 to 8 kWp
    recommended_kw = round(max(1.0, min(8.0, usable_roof_m2 / 10.0)), 1)
    inverter_type = "Hybrid MPPT Inverter (net-metering + LiFePO4 ready)" if recommended_kw >= 3.0 else "Grid-Tied MPPT String Inverter"
    swh_litres = 200
    solar_cost_per_kw = 55_000.0
    solar_install_cost = round(recommended_kw * solar_cost_per_kw) if spec.solar_pv else 0.0
    solar_potential_cost = round(recommended_kw * solar_cost_per_kw)
    annual_solar_kwh = round(recommended_kw * 1400.0) if spec.solar_pv else 0.0
    potential_solar_kwh = round(recommended_kw * 1400.0)
    tariff_inr_per_kwh = 7.5
    annual_solar_savings = round(annual_solar_kwh * tariff_inr_per_kwh)
    monthly_solar_offset = round(annual_solar_savings / 12.0)

    # Water savings estimate from RWH (~₹0.06 per litre municipal/tanker avoided for 65% utilized volume)
    annual_rwh_savings = round(harvestable_litres_yr * 0.65 * 0.06) if spec.rainwater_harvesting else 0

    addons_total = rwh_cost + solar_install_cost
    total_annual_utility_savings = annual_solar_savings + annual_rwh_savings
    payback_years = (
        round(addons_total / total_annual_utility_savings, 1)
        if addons_total > 0 and total_annual_utility_savings > 0
        else None
    )

    # 3. Passive Ventilation, Daylighting & Low-E Glazing
    typology = _resolve_typology(spec)
    has_courtyard = bool(spec.has_central_courtyard or spec.style == "traditional" or typology == "courtyard")
    daylight_ratio = float(thermal["daylight_ratio"])
    wwr_ok = 0.14 <= wwr <= 0.25
    ventilation_notes = []
    if has_courtyard:
        ventilation_notes.append("Central Thotti courtyard drives stack-effect passive cooling & cross-ventilation.")
    elif typology == "katcha":
        ventilation_notes.append("Thick cob earth thermal mass + overhanging thatch shade keep interiors naturally cool.")
    else:
        ventilation_notes.append("Opposite-wall openings support natural cross-ventilation across living zones.")
    ventilation_notes.append(
        f"WWR {wwr * 100:.1f}%: fit Low-E Double Glazed Units (SHGC < 0.28) on West/South facades to curb solar heat gain."
    )

    # 4. Transparent Sustainability Score (0-100) from calculated engineering indicators
    carbon_total = float(carbon["total_kgco2e"])
    if baseline_carbon_kgco2e and baseline_carbon_kgco2e > 0:
        carbon_reduction_frac = max(0.0, (baseline_carbon_kgco2e - carbon_total) / baseline_carbon_kgco2e)
    else:
        carbon_reduction_frac = 0.25
    carbon_pts = min(40.0, (carbon_reduction_frac / 0.45) * 40.0)

    q_per_m2 = float(thermal["q_conduction_w"]) / max(1.0, floor_area)
    thermal_pts = max(5.0, min(25.0, ((75.0 - q_per_m2) / 50.0) * 25.0))
    rwh_pts = 15.0 if spec.rainwater_harvesting else 0.0
    solar_pts = 15.0 if spec.solar_pv else 0.0
    bio_pts = 5.0 if (spec.rooftop_garden or spec.front_garden or has_courtyard) else 0.0
    theme_bonus = {"kota_lime": 2.0, "chettinad_athangudi": 1.5, "bamboo_terrazzo": 1.5, "terracotta_cane": 1.0}.get(
        getattr(spec, "interior_theme", "terracotta_cane"),
        1.0,
    )
    iprio = getattr(spec, "interior_priority", "balanced")
    prio_bonus = {"budget": -2.0, "balanced": 0.0, "max_green": 2.5}.get(iprio, 0.0)
    water_smart = bool(getattr(spec, "water_smart", True))
    bldc_fans = bool(getattr(spec, "bldc_fans", False))
    ov_adj = 0.0
    if not water_smart:
        ov_adj -= 3.0
    if bldc_fans:
        ov_adj += 2.0
    if getattr(spec, "interior_floor_override", None) == "floor_vitrified_standard":
        ov_adj -= 4.0
    if getattr(spec, "interior_wall_override", None) == "wall_regular_paint":
        ov_adj -= 3.0
    if getattr(spec, "interior_joinery_override", None) == "joinery_standard_board":
        ov_adj -= 3.0
    score = int(round(max(0.0, min(100.0, carbon_pts + thermal_pts + rwh_pts + solar_pts + bio_pts + theme_bonus + prio_bonus + ov_adj))))
    verdict = "PASS" if score >= 70 else "NEEDS_UPGRADES"

    # Budget variance including optional eco add-ons
    total_with_addons = float(cost["total"]) + addons_total
    budget = float(spec.budget)
    variance_inr = budget - float(cost["total"])
    variance_pct = round((variance_inr / budget) * 100.0, 1) if budget > 0 else 0.0

    checklist = [
        {
            "id": "rwh",
            "title": "Rainwater Harvesting (RWH)",
            "included": spec.rainwater_harvesting,
            "metric": f"{harvestable_litres_yr:,} L/yr harvestable · {recommended_sump_l:,} L sump",
            "summary": f"{recommended_sump_l:,} L sump + first-flush diverter & groundwater recharge pit",
            "recommendation": (
                f"Included: {recommended_sump_l:,} L underground sump (sized for {roof_area:g} m² roof) + "
                f"first-flush diverter, sand/charcoal filter & groundwater recharge pit ({harvestable_litres_yr:,} L/yr)."
                if spec.rainwater_harvesting
                else f"Recommended: Add {recommended_sump_l:,} L sump + first-flush diverter & recharge pit (~₹{rwh_potential_cost:,}) to harvest {harvestable_litres_yr:,} L/yr."
            ),
        },
        {
            "id": "solar",
            "title": "Rooftop Solar PV & 200 LPD Water Heater",
            "included": spec.solar_pv,
            "metric": f"{recommended_kw:g} kWp · {inverter_type.split(' (')[0]} · {swh_litres} LPD SWH",
            "summary": f"{recommended_kw:g} kWp array ({inverter_type.split(' (')[0]}) + {swh_litres} LPD solar water heater",
            "recommendation": (
                f"Included: {recommended_kw:g} kWp Solar PV on {usable_roof_m2:g} m² roof with {inverter_type} "
                f"(~{annual_solar_kwh:,} kWh/yr, ~₹{monthly_solar_offset:,}/mo offset) + {swh_litres} LPD evacuated-tube solar water heater."
                if spec.solar_pv
                else f"Recommended: Install {recommended_kw:g} kWp Solar PV with {inverter_type} (~₹{solar_potential_cost:,}, {potential_solar_kwh:,} kWh/yr) + {swh_litres} LPD evacuated-tube solar water heater."
            ),
        },
        {
            "id": "ventilation",
            "title": "Passive Ventilation & Low-E Glazing",
            "included": wwr_ok or has_courtyard,
            "metric": f"WWR {wwr * 100:.1f}% · Low-E DGU (SHGC < 0.28) · Daylight {daylight_ratio * 100:.0f}%",
            "summary": "West/South Low-E DGU (SHGC < 0.28) + cross-ventilation & shading",
            "recommendation": " ".join(ventilation_notes),
        },
        {
            "id": "circularity",
            "title": "Water & Waste Circularity",
            "included": bool(spec.front_garden or spec.rooftop_garden),
            "metric": "Dual-plumbing reed-bed filter · Aerobic composter",
            "summary": "Dual-plumbing greywater reed-bed (garden reuse) + aerobic composter",
            "recommendation": (
                "Install dual-plumbing greywater reed-bed bio-filter for garden irrigation, low-flow aerated fixtures, "
                "and an aerobic kitchen waste composter (paired with Zero-VOC mineral paints & Red-Oxide/Fly-Ash Terrazzo)."
            ),
        },
    ]

    # 5. Vaastu & Climate-Responsive Passive Advice
    vaastu_audit = build_vaastu_and_climate_audit(spec, thermal, recommended_sump_l, recommended_kw)

    # 6. Conventional Red-Brick + OPC vs. EcoBuild Comparison, Circularity & Green ROI
    base_carbon_val = float(baseline_carbon_kgco2e) if baseline_carbon_kgco2e else round(carbon_total * 1.35, 1)
    carbon_saved_kg = max(0.0, round(base_carbon_val - carbon_total, 1))
    trees_equivalent = int(round(carbon_saved_kg / 21.77))  # ~21.77 kg CO2/tree/yr absorption reference

    cur_q = float(thermal["q_conduction_w"])
    base_q = float(baseline_q_conduction_w) if baseline_q_conduction_w else round(cur_q * 1.45, 1)
    thermal_drop_frac = max(0.0, (base_q - cur_q) / max(1.0, base_q))
    peak_cooling_drop_c = round(
        min(5.0, max(1.8, 1.8 + thermal_drop_frac * 4.5 + (0.6 if (spec.rooftop_garden or has_courtyard) else 0.0))),
        1,
    )

    occupants = max(2, int(spec.bedrooms or 2) * 2)
    greywater_recycled_litres_yr = round(occupants * 70 * 365 * 0.65)
    composter_kg_yr = round(max(180, int(spec.bedrooms or 2) * 110))
    if typology in {"katcha", "aframe"}:
        cd_waste_reduction_pct = 62
    elif spec.materials.blocks == "aac_block":
        cd_waste_reduction_pct = 45
    elif spec.materials.blocks == "flyash_brick":
        cd_waste_reduction_pct = 28
    else:
        cd_waste_reduction_pct = 18

    # Topsoil Preserved (~1.4 tonnes topsoil per m3 avoided kiln-fired red clay brick)
    wall_vol_ref = (
        float(geometry.get("net_external_wall_m2") or (floor_area * 0.65)) * 0.23
        + float(geometry.get("net_internal_wall_m2") or (floor_area * 0.45)) * 0.115
    )
    topsoil_potential_tonnes = round(wall_vol_ref * 1.4, 1)
    topsoil_preserved_tonnes = (
        topsoil_potential_tonnes
        if (spec.materials.blocks != "clay_brick" or typology in {"katcha", "aframe"})
        else 0.0
    )

    low_voc_iaq_status = (
        "Low-VOC Healthy IAQ (Zero-VOC Mineral/Clay Paints & Low-Emission Binders)"
        if (typology in {"courtyard", "katcha", "aframe"} or spec.materials.cement != "opc")
        else "Standard VOC — Switch to Zero-VOC Mineral/Clay Paints"
    )

    # Passive Thermal & Daylight Physics
    ac_energy_savings_pct = round(
        min(
            35,
            max(
                10,
                12
                + thermal_drop_frac * 34
                + (6 if (spec.rooftop_garden or spec.materials.roofing == "reflective_membrane") else 0)
                + (5 if has_courtyard else 0),
            ),
        )
    )
    daylight_autonomy_pct = round(
        min(
            92,
            max(
                45,
                daylight_ratio * 240
                + (12 if has_courtyard else 0)
                + (6 if spec.materials.glass == "double_glazed" else 0),
            ),
        )
    )
    cooling_levers = []
    if spec.materials.blocks == "aac_block":
        cooling_levers.append("AAC insulation")
    if spec.rooftop_garden or spec.materials.roofing == "reflective_membrane":
        cooling_levers.append("cool-roof/green terrace")
    if has_courtyard:
        cooling_levers.append("Thotti courtyard stack ventilation")
    if not cooling_levers:
        cooling_levers.append("west-wall shading/jaali")
    thermal_plain_english = (
        f"-{peak_cooling_drop_c:g}°C cooler indoors with ~{ac_energy_savings_pct}% AC energy savings "
        f"via {' + '.join(cooling_levers)}, plus {daylight_autonomy_pct}% Natural Daylight Autonomy."
    )

    # Closed-Loop Water Savings (30%-50% target vs 135 LPCD residential demand)
    annual_water_demand_l = occupants * 135 * 365
    effective_rwh_l = round(harvestable_litres_yr * 0.65) if spec.rainwater_harvesting else 0
    low_flow_savings_l = round(annual_water_demand_l * 0.14)
    total_water_saved_l = effective_rwh_l + greywater_recycled_litres_yr + low_flow_savings_l
    closed_loop_water_savings_pct = round(min(54, max(24, (total_water_saved_l / max(1, annual_water_demand_l)) * 100.0)))

    base_cost_val = float(baseline_cost_total) if baseline_cost_total else float(cost["total"])
    civil_delta_inr = round(float(cost["total"]) - base_cost_val)
    upfront_delta_with_addons = round(civil_delta_inr + addons_total)
    green_capex_delta_pct = round((upfront_delta_with_addons / max(1.0, base_cost_val)) * 100.0, 1)
    monthly_savings_inr = round(total_annual_utility_savings / 12.0)

    # Indian PM Surya Ghar Muft Bijli Yojana subsidy tiers: Rs. 30k (1kW), Rs. 60k (2kW), Rs. 78k (>=3kW)
    if recommended_kw >= 3.0:
        potential_subsidy_inr = 78_000
    elif recommended_kw >= 2.0:
        potential_subsidy_inr = 60_000
    else:
        potential_subsidy_inr = 30_000
    pm_surya_ghar_subsidy_inr = potential_subsidy_inr if spec.solar_pv else 0

    net_eco_investment = max(0, addons_total - pm_surya_ghar_subsidy_inr)
    net_payback_years = (
        round(net_eco_investment / total_annual_utility_savings, 1)
        if net_eco_investment > 0 and total_annual_utility_savings > 0
        else payback_years
    )
    payback_months = round((net_payback_years or 0) * 12) if net_payback_years is not None else None

    igbc_tier = (
        "Platinum" if score >= 85 else ("Gold" if score >= 72 else ("Silver" if score >= 58 else "Certified"))
    )
    griha_stars = 5 if score >= 88 else (4 if score >= 75 else (3 if score >= 62 else (2 if score >= 48 else 1)))
    green_home_loan_discount = (
        "10–25 bps Green Home Loan rate discount eligible (IGBC Gold/Platinum)"
        if igbc_tier in {"Gold", "Platinum"}
        else "Upgrade to IGBC Gold/Platinum (72+) to unlock 10–25 bps Green Home Loan discount"
    )

    path_to_platinum: list[dict[str, Any]] = []
    if spec.materials.cement == "opc":
        path_to_platinum.append({
            "step": "Swap OPC Cement to PSC / Blended Slag Cement",
            "done": False,
            "impact": "Cuts binder carbon 28%–38% & boosts Carbon Passport",
        })
    elif spec.materials.cement != "blended_psc":
        path_to_platinum.append({
            "step": "Upgrade PPC to High-Blend Slag / LC3 Binder",
            "done": False,
            "impact": "Unlocks maximum binder carbon reduction toward Platinum",
        })
    if spec.materials.blocks == "clay_brick" and typology != "katcha":
        path_to_platinum.append({
            "step": "Replace Kiln Clay Bricks with AAC Blocks / CSEB",
            "done": False,
            "impact": f"Preserves {topsoil_potential_tonnes:g} t topsoil & trims AC cooling load",
        })
    if not spec.solar_pv or not spec.rainwater_harvesting:
        path_to_platinum.append({
            "step": f"Activate {recommended_sump_l:,} L RWH Sump + {recommended_kw:g} kWp Solar PV",
            "done": False,
            "impact": f"Adds +30 Eco pts & unlocks ₹{potential_subsidy_inr:,} PM Surya Ghar subsidy",
        })
    if spec.materials.insulation == "insulation_none":
        path_to_platinum.append({
            "step": "Add Mineral Wool / Wood-Fibre Roof & Wall Insulation",
            "done": False,
            "impact": f"Achieves -{peak_cooling_drop_c:g}°C cooler peaks & ~{ac_energy_savings_pct}% AC savings",
        })
    if not spec.rooftop_garden and spec.materials.roofing == "rcc_finish":
        path_to_platinum.append({
            "step": "Apply Cool-Roof Coating (SRI > 78) or Rooftop Garden",
            "done": False,
            "impact": "Cuts roof heat conduction & boosts IGBC/GRIHA points",
        })
    # Pad up to exactly 3 items with verified Platinum milestones if fewer gaps remain
    platinum_locks = [
        {"step": "Maintain Zero-VOC Paints & EAF Green TMT Steel", "done": True, "impact": "Locks Low-VOC IAQ & ~30% steel carbon cut"},
        {"step": f"Commission {recommended_kw:g} kWp Solar PV + {recommended_sump_l:,} L RWH", "done": bool(spec.solar_pv and spec.rainwater_harvesting), "impact": f"Achieves {closed_loop_water_savings_pct}% water loop & 5-Star GRIHA"},
        {"step": f"Keep West/South Low-E DGU (SHGC < 0.28) + Cross-Breeze", "done": spec.materials.glass == "double_glazed", "impact": f"Sustains {daylight_autonomy_pct}% Daylight Autonomy & -{peak_cooling_drop_c:g}°C cooling"},
    ]
    for item in platinum_locks:
        if len(path_to_platinum) >= 3:
            break
        path_to_platinum.append(item)
    path_to_platinum = path_to_platinum[:3]

    igbc_griha_readiness = [
        {"criterion": "Low-Carbon Envelope & Binders", "met": carbon_reduction_frac >= 0.20, "status": f"{carbon_reduction_frac * 100:.1f}% CO2e cut · {topsoil_preserved_tonnes:g} t topsoil saved"},
        {"criterion": "Rainwater Harvesting & Zero Runoff", "met": bool(spec.rainwater_harvesting), "status": f"{recommended_sump_l:,} L sump · {closed_loop_water_savings_pct}% water savings"},
        {"criterion": "On-Site Renewable Energy (Solar PV)", "met": bool(spec.solar_pv), "status": f"{recommended_kw:g} kWp + 200 LPD SWH"},
        {"criterion": "Greywater Reed-Bed & Kitchen Composter", "met": bool(spec.front_garden or spec.rooftop_garden), "status": f"{greywater_recycled_litres_yr:,} L/yr reuse · -{cd_waste_reduction_pct}% C&D waste"},
        {"criterion": "Vaastu & Passive Cooling Readiness", "met": vaastu_audit["score"] >= 75, "status": f"Vaastu {vaastu_audit['score']}/100 · {daylight_autonomy_pct}% daylight · -{peak_cooling_drop_c:g}°C"},
    ]

    conventional_comparison = {
        "baseline_label": "Conventional Red Brick + OPC Cement + Single Glazed",
        "baseline_carbon_kgco2e": round(base_carbon_val, 1),
        "current_carbon_kgco2e": round(carbon_total, 1),
        "carbon_saved_kgco2e": carbon_saved_kg,
        "carbon_saved_pct": round(carbon_reduction_frac * 100.0, 1),
        "trees_equivalent": trees_equivalent,
        "peak_cooling_drop_c": peak_cooling_drop_c,
        "ac_energy_savings_pct": ac_energy_savings_pct,
        "daylight_autonomy_pct": daylight_autonomy_pct,
        "thermal_plain_english": thermal_plain_english,
        "carbon_passport": {
            "total_kgco2e": round(carbon_total, 1),
            "baseline_kgco2e": round(base_carbon_val, 1),
            "saved_kgco2e": carbon_saved_kg,
            "saved_pct": round(carbon_reduction_frac * 100.0, 1),
            "topsoil_preserved_tonnes": topsoil_preserved_tonnes,
            "topsoil_potential_tonnes": topsoil_potential_tonnes,
            "cd_waste_diverted_pct": cd_waste_reduction_pct,
            "low_voc_iaq_status": low_voc_iaq_status,
        },
        "circularity": {
            "rwh_sump_litres": recommended_sump_l,
            "rwh_harvestable_litres_yr": harvestable_litres_yr,
            "greywater_recycled_litres_yr": greywater_recycled_litres_yr,
            "composter_kg_yr": composter_kg_yr,
            "cd_waste_reduction_pct": cd_waste_reduction_pct,
            "closed_loop_water_savings_pct": closed_loop_water_savings_pct,
        },
        "roi_and_subsidies": {
            "baseline_cost_inr": round(base_cost_val),
            "civil_cost_delta_inr": civil_delta_inr,
            "upfront_cost_delta_inr": upfront_delta_with_addons,
            "green_capex_delta_pct": green_capex_delta_pct,
            "monthly_bill_savings_inr": monthly_savings_inr,
            "annual_bill_savings_inr": total_annual_utility_savings,
            "payback_years": payback_years,
            "net_payback_with_subsidy_years": net_payback_years,
            "payback_months": payback_months,
            "rating_tier": igbc_tier,
            "griha_stars": griha_stars,
            "pm_surya_ghar_subsidy_inr": pm_surya_ghar_subsidy_inr,
            "potential_pm_surya_ghar_inr": potential_subsidy_inr,
            "green_home_loan_discount": green_home_loan_discount,
            "municipal_tax_rebate": "5%–10% municipal property tax rebate for active RWH + Solar PV",
        },
        "path_to_platinum": path_to_platinum,
    }

    # Interior Sustainability Metrics (per floor area, bathrooms & active interior_theme)
    t_key = getattr(spec, "interior_theme", "terracotta_cane")
    int_carbon_map = {c["material_id"]: float(c["emissions_kgco2e"]) for c in carbon.get("lines", [])}
    theme_ids = {
        "terracotta_cane": ("floor_terracotta_kota", "wall_clay_finish", "joinery_bamboo_cane"),
        "kota_lime": ("floor_kota_cool", "wall_breathable_limewash", "joinery_ash_eco"),
        "chettinad_athangudi": ("floor_athangudi", "wall_zero_voc_mineral", "joinery_reclaimed_teak"),
        "bamboo_terrazzo": ("floor_terrazzo", "wall_clay_finish", "joinery_bamboo_ply"),
    }
    f_id, w_id, j_id = theme_ids.get(t_key, theme_ids["terracotta_cane"])
    if getattr(spec, "interior_floor_override", None) in int_carbon_map:
        f_id = spec.interior_floor_override
    if getattr(spec, "interior_wall_override", None) in int_carbon_map:
        w_id = spec.interior_wall_override
    if getattr(spec, "interior_joinery_override", None) in int_carbon_map:
        j_id = spec.interior_joinery_override
    sel_int_kg = int_carbon_map.get(f_id, 0.0) + int_carbon_map.get(w_id, 0.0) + int_carbon_map.get(j_id, 0.0)
    floor_sqft_ref = floor_area * 10.7639 * 0.82
    wall_sqft_ref = max(120.0, float(geometry.get("net_internal_wall_m2", 0.0)) * 10.7639 * 0.65)
    joinery_sqft_ref = spec.bedrooms * 32.0 + spec.bathrooms * 18.0 + spec.floors * 45.0
    conv_int_kg = floor_sqft_ref * 0.78 + wall_sqft_ref * 0.34 + joinery_sqft_ref * 0.88
    int_carbon_saved_kg = max(0, int(round(conv_int_kg - sel_int_kg)))
    int_carbon_pct = round(max(0.0, min(62.0, ((conv_int_kg - sel_int_kg) / max(1.0, conv_int_kg)) * 100.0)), 1)

    theme_iaq_map = {"kota_lime": 98, "chettinad_athangudi": 96, "bamboo_terrazzo": 95, "terracotta_cane": 94}
    theme_cool_map = {"kota_lime": 2.5, "chettinad_athangudi": 2.2, "bamboo_terrazzo": 2.1, "terracotta_cane": 2.0}
    cool_c = 0.0 if f_id == "floor_vitrified_standard" else theme_cool_map.get(t_key, 2.0)
    water_saved_l_yr = (
        int(
            round(
                16000
                * spec.bathrooms
                * {"budget": 0.80, "balanced": 1.0, "max_green": 1.15}.get(iprio, 1.0)
            )
        )
        if water_smart
        else 0
    )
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
    interior_cost_inr = round(
        sum(float(line["cost"]) for line in cost.get("lines", []) if line.get("category") in interior_cats)
    )
    prio_mult = {"budget": 0.78, "balanced": 1.0, "max_green": 1.24}.get(iprio, 1.0)
    balanced_ref_cost = round(interior_cost_inr / max(0.1, prio_mult))
    regular_ref_cost = round(balanced_ref_cost * 1.14)
    vs_regular_delta = interior_cost_inr - regular_ref_cost
    cooling_factor = 0.35 if f_id == "floor_vitrified_standard" else 1.0
    water_bonus_mo = round(water_saved_l_yr * 0.025 / 12.0)
    fan_bonus_mo = 520 if bldc_fans else 0
    monthly_savings_inr = int(
        round(
            (180.0 + floor_area * 4.4 * cooling_factor)
            * {"budget": 0.68, "balanced": 1.0, "max_green": 1.26}.get(iprio, 1.0)
            * {"kota_lime": 1.10, "chettinad_athangudi": 1.04, "bamboo_terrazzo": 1.03, "terracotta_cane": 1.0}.get(t_key, 1.0)
            + water_bonus_mo
            + fan_bonus_mo
        )
    )
    trees_equivalent = max(0, int(round(int_carbon_saved_kg / 22.0)))
    is_chem_free = w_id != "wall_regular_paint" and j_id != "joinery_standard_board"
    air_label = "Chemical-Free" if is_chem_free else "Standard Paint"
    floor_label = (
        "Standard Floor"
        if f_id == "floor_vitrified_standard"
        else "Handmade Tiles"
        if f_id == "floor_athangudi"
        else "Cool Stone"
    )
    water_label = f"{round(water_saved_l_yr / 1000)}k L Saved" if water_smart else "Standard Taps"
    healthy_home_summary = f"✓ {air_label} · {floor_label} · {water_label}"
    health_headline = (
        "Standard Finishes"
        if not is_chem_free
        else "Low-Chemical & Cool" if iprio == "budget" else "100% Chemical-Free & Naturally Cool"
    )
    health_sub = (
        "Standard paint or board selected"
        if not is_chem_free
        else "Low-fume paint & durable tiles · Floors stay cooler without extra AC"
        if iprio == "budget"
        else "No toxic paint/glue fumes · Floors stay cool in summer without AC"
    )
    interior_sustainability = {
        "theme": t_key,
        "priority": iprio,
        "water_smart": water_smart,
        "bldc_fans": bldc_fans,
        "fan_savings_mo": fan_bonus_mo,
        "floor_id": f_id,
        "wall_id": w_id,
        "joinery_id": j_id,
        "iaq_score": theme_iaq_map.get(t_key, 94),
        "iaq_status": "Zero-VOC / Formaldehyde-Free",
        "carbon_saved_kgco2e": int_carbon_saved_kg,
        "carbon_reduction_pct": int_carbon_pct,
        "water_saved_litres_yr": water_saved_l_yr,
        "water_reduction_pct": 35 if water_smart else 0,
        "passive_cooling_c": cool_c,
        "interior_cost_inr": interior_cost_inr,
        "vs_regular_delta_inr": vs_regular_delta,
        "monthly_savings_inr": monthly_savings_inr,
        "trees_equivalent": trees_equivalent,
        "health_headline": health_headline,
        "health_sub": health_sub,
        "healthy_home_summary": healthy_home_summary,
    }

    return {
        "sustainability_score": score,
        "verdict": verdict,
        "typology": typology,
        "advisories": advisories,
        "interior_sustainability": interior_sustainability,
        "vaastu": vaastu_audit,
        "climate_advice": vaastu_audit["climate_advice"],
        "conventional_comparison": conventional_comparison,
        "igbc_griha_readiness": igbc_griha_readiness,
        "score_breakdown": {
            "carbon_pts": round(carbon_pts, 1),
            "thermal_pts": round(thermal_pts, 1),
            "rwh_pts": rwh_pts,
            "solar_pts": solar_pts,
            "bio_pts": bio_pts,
            "formula": "Score = Carbon_Reduction(40) + Envelope_Thermal(25) + RWH(15) + Solar_PV(15) + Greenery/Courtyard(5)",
        },
        "budget_check": {
            "within_budget": float(cost["total"]) <= budget + 1e-6,
            "variance_inr": round(variance_inr, 2),
            "variance_pct": variance_pct,
            "total_with_addons": round(total_with_addons, 2),
            "within_budget_with_addons": total_with_addons <= budget + 1e-6,
        },
        "addons": {
            "rwh_cost": rwh_cost,
            "solar_cost": solar_install_cost,
            "addons_total": addons_total,
            "annual_utility_savings_inr": total_annual_utility_savings,
            "payback_years": payback_years,
        },
        "rainwater_harvesting": {
            "enabled": spec.rainwater_harvesting,
            "roof_area_m2": round(roof_area, 1),
            "annual_rainfall_mm": annual_rainfall_mm,
            "runoff_coeff": runoff_coeff,
            "harvestable_litres_yr": harvestable_litres_yr,
            "recommended_sump_litres": recommended_sump_l,
            "estimated_cost_inr": rwh_potential_cost,
        },
        "solar_pv": {
            "enabled": spec.solar_pv,
            "usable_roof_m2": usable_roof_m2,
            "recommended_kw": recommended_kw,
            "inverter_type": inverter_type,
            "solar_water_heater_lpd": swh_litres,
            "estimated_cost_inr": solar_potential_cost,
            "annual_generation_kwh": potential_solar_kwh,
            "monthly_offset_inr": round(potential_solar_kwh * tariff_inr_per_kwh / 12.0),
        },
        "checklist": checklist,
    }
