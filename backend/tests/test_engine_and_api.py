"""Automated tests for ECOBUILD AI math engine, AI parser, optimiser, and FastAPI endpoints."""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.ai_processor import fallback_parse, merge_model_output, parse_requirements
from backend.analysis import analyze
from backend.geometry import compute_geometry
from backend.main import app
from backend.material_recommender import recommend
from backend.models import BuildingSpec, MaterialSelection
from backend.optimiser import optimise

ACCEPTANCE_BRIEF = (
    "Design a three-storey sustainable house with three bedrooms, two balconies, "
    "a rooftop garden and a front garden. My budget is ₹35 lakh."
)


def test_geometry_and_single_waste_accounting() -> None:
    spec = BuildingSpec(
        floors=2,
        length=10,
        width=8,
        floor_height=3.0,
        bedrooms=2,
        bathrooms=2,
        balcony=True,
        balcony_count=2,
        materials=MaterialSelection(),
    )
    geom = compute_geometry(spec)
    assert geom["floor_area_m2"] == pytest.approx(160.0)
    assert geom["volume_m3"] == pytest.approx(480.0)
    assert geom["roof_area_m2"] == pytest.approx(80.0)
    assert geom["net_external_wall_m2"] < geom["gross_external_wall_m2"]

    result = analyze(spec, detailed=True)
    # Verify procurement = net * (1 + waste_rate) and waste is not double-counted
    for item in result["quantities"]["items"]:
        expected_proc = item["net"] * (1 + item["waste_rate"])
        assert item["procurement"] == pytest.approx(expected_proc, rel=1e-3)
        assert item["cost"] == pytest.approx(item["procurement"] * item["unit_price"], rel=1e-4)

    # Verify carbon percentages sum to ~100%
    pct_sum = sum(line["percent"] for line in result["carbon"]["lines"])
    assert pct_sum == pytest.approx(100.0, abs=0.2)

    # Verify thermal Q = U * A * delta_t component sum
    q_sum = sum(c["q_watts"] for c in result["thermal"]["components"])
    assert result["thermal"]["q_conduction_w"] == pytest.approx(q_sum, abs=0.1)


def test_fallback_parser_and_llm_math_rejection() -> None:
    parsed = fallback_parse(ACCEPTANCE_BRIEF)
    spec = BuildingSpec.model_validate(parsed["spec"])
    assert spec.floors == 3
    assert spec.bedrooms == 3
    assert spec.balcony is True
    assert spec.balcony_count == 2
    assert spec.rooftop_garden is True
    assert spec.front_garden is True
    assert spec.budget == pytest.approx(3_500_000)

    # Ensure raw LLM numerical fields are discarded
    merged = merge_model_output(
        parsed,
        {"cost": 999999, "carbon": 123, "length": 11, "interior_notes": "Open plan"},
    )
    assert "cost" not in merged["spec"]
    assert any("Numerical results from the language model were ignored" in w for w in merged["warnings"])


def test_optimiser_feasible_and_infeasible_cases() -> None:
    parsed = asyncio.run(parse_requirements(ACCEPTANCE_BRIEF))
    spec = BuildingSpec.model_validate(parsed["spec"])
    opt = optimise(spec)
    assert opt["feasible"] is True
    assert opt["pareto_count"] >= 1
    assert len(opt["alternatives"]) >= 3

    ids = {alt["id"] for alt in opt["alternatives"]}
    assert {"lowest_cost", "lowest_carbon", "balanced"}.issubset(ids)
    for alt in opt["alternatives"]:
        assert alt["objectives"]["cost"] <= spec.budget + 1e-6
        assert alt["spec"]["floors"] == 3
        assert alt["spec"]["bedrooms"] == 3
        assert alt["spec"]["rooftop_garden"] is True
        assert alt["spec"]["front_garden"] is True

    # Tight impossible budget should explain clearly
    tight = spec.model_copy(update={"budget": 200_000})
    infeasible = optimise(tight)
    assert infeasible["feasible"] is False
    assert "budget" in infeasible["reason"].lower()
    assert len(infeasible["suggestions"]) >= 1


def test_material_recommender_no_fake_suppliers() -> None:
    spec = BuildingSpec()
    recs = recommend(spec)
    assert recs["supplier_status"] == "Supplier information unavailable"
    for group in recs["groups"]:
        for alt in group["alternatives"]:
            assert alt["supplier"] == "Supplier information unavailable"
            assert alt["verified"] is False


def test_api_end_to_end_and_sqlite_crud(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    test_db = tmp_path / "test_ecobuild.db"
    monkeypatch.setenv("ECOBUILD_DB", str(test_db))
    monkeypatch.setenv("AI_PROVIDER", "off")

    with TestClient(app) as client:
        assert client.get("/api/health").status_code == 200
        mats = client.get("/api/materials")
        assert mats.status_code == 200
        assert len(mats.json()["materials"]) >= 15

        parse_resp = client.post("/api/parse", json={"brief": ACCEPTANCE_BRIEF})
        assert parse_resp.status_code == 200
        parse_data = parse_resp.json()
        assert parse_data["spec"]["floors"] == 3

        analyze_resp = client.post("/api/analyze", json=parse_data["spec"])
        assert analyze_resp.status_code == 200
        analyze_data = analyze_resp.json()
        assert "analysis" in analyze_data and "baseline" in analyze_data

        opt_resp = client.post("/api/optimise", json=parse_data["spec"])
        assert opt_resp.status_code == 200
        opt_data = opt_resp.json()
        assert opt_data["feasible"] is True

        # Save project
        balanced = next(a for a in opt_data["alternatives"] if a["id"] == "balanced")
        create_resp = client.post(
            "/api/projects",
            json={
                "name": "Hackathon Eco House",
                "spec": balanced["spec"],
                "optimisation": opt_data,
            },
        )
        assert create_resp.status_code == 201
        created = create_resp.json()
        pid = created["id"]

        # Read & list
        list_resp = client.get("/api/projects")
        assert list_resp.status_code == 200
        assert list_resp.json()["summary"]["project_count"] == 1

        # Rename
        rename_resp = client.patch(f"/api/projects/{pid}", json={"name": "Eco House v2"})
        assert rename_resp.status_code == 200
        assert rename_resp.json()["name"] == "Eco House v2"

        # Update
        updated_spec = dict(balanced["spec"])
        updated_spec["floors"] = 2
        put_resp = client.put(
            f"/api/projects/{pid}",
            json={"name": "Eco House v2", "spec": updated_spec},
        )
        assert put_resp.status_code == 200
        assert put_resp.json()["floors"] == 2

        # Delete
        del_resp = client.delete(f"/api/projects/{pid}")
        assert del_resp.status_code == 200
        assert client.get(f"/api/projects/{pid}").status_code == 404

        # Verify HTML pages serve cleanly
        for page in ("/", "/index.html", "/studio.html", "/projects.html"):
            resp = client.get(page)
            assert resp.status_code == 200
            assert "ECOBUILD AI" in resp.text


def test_thotti_mane_p5_synthesizer_and_sustainability_audit() -> None:
    brief = (
        "Design a 2BHK vintage Thotti Mane with a central open courtyard, "
        "Mangalore tiled roof, and warm lighting within ₹28 Lakh"
    )
    parsed = fallback_parse(brief)
    spec = BuildingSpec.model_validate(parsed["spec"])
    assert spec.has_central_courtyard is True
    assert spec.style == "traditional"
    assert spec.budget == pytest.approx(2_800_000)
    assert len(spec.rooms) >= 4

    result = analyze(spec, detailed=True)
    audit = result["sustainability_audit"]
    assert 0 <= audit["sustainability_score"] <= 100
    assert audit["rainwater_harvesting"]["harvestable_litres_yr"] > 0
    assert audit["solar_pv"]["recommended_kw"] >= 1.0
    assert len(audit["checklist"]) == 4

    with TestClient(app) as client:
        an_resp = client.post("/api/analyze", json=spec.model_dump())
        assert an_resp.status_code == 200
        an_data = an_resp.json()
        assert "BUILDING_SPEC" in an_data["p5jsCode"]
        assert "lightFalloff(1.0, 0.0035, 0.000012)" in an_data["p5jsCode"]
        assert len(an_data["lineByLineBreakdown"]) >= 5

        fp_resp = client.post(
            "/api/parse-floorplan",
            json={"image_base64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB", "mime_type": "image/png"},
        )
        assert fp_resp.status_code == 200
        assert fp_resp.json()["requires_api_key"] is True


def test_universal_typologies_katcha_and_aframe() -> None:
    katcha = fallback_parse("generate the katcha house")
    k_spec = BuildingSpec.model_validate(katcha["spec"])
    assert k_spec.typology == "katcha"
    assert k_spec.has_central_courtyard is False
    assert k_spec.floors == 1
    assert "Thatch" in k_spec.roof_type
    assert any("charpai" in (r.furniture or []) for r in k_spec.rooms)

    aframe = fallback_parse("Build an A-frame wooden cabin with a loft")
    a_spec = BuildingSpec.model_validate(aframe["spec"])
    assert a_spec.typology == "aframe"
    assert a_spec.has_central_courtyard is False
    assert "A-Frame" in a_spec.roof_type


def test_typology_smart_material_and_eco_advisories() -> None:
    modern_spec = BuildingSpec.model_validate(fallback_parse(ACCEPTANCE_BRIEF)["spec"])
    modern_audit = analyze(modern_spec, detailed=True)["sustainability_audit"]
    assert "PSC" in modern_audit["advisories"]["cement"]["spec_name"]
    assert "LC3" in modern_audit["advisories"]["cement"]["detail"]
    assert "AAC" in modern_audit["advisories"]["blocks"]["spec_name"]
    assert "EAF" in modern_audit["advisories"]["steel"]["spec_name"]
    assert "SHGC < 0.28" in modern_audit["advisories"]["glazing"]["spec_name"]
    assert "Zero-VOC" in modern_audit["advisories"]["finishes"]["spec_name"]
    assert modern_audit["solar_pv"]["solar_water_heater_lpd"] == 200

    courtyard_spec = BuildingSpec.model_validate(fallback_parse("Thotti Mane courtyard house")["spec"])
    courtyard_audit = analyze(courtyard_spec, detailed=True)["sustainability_audit"]
    assert "Surkhi-Lime" in courtyard_audit["advisories"]["cement"]["spec_name"]
    assert "Laterite" in courtyard_audit["advisories"]["blocks"]["spec_name"]

    katcha_spec = BuildingSpec.model_validate(fallback_parse("generate the katcha house")["spec"])
    katcha_audit = analyze(katcha_spec, detailed=True)["sustainability_audit"]
    assert "Stabilised Soil-Lime" in katcha_audit["advisories"]["cement"]["spec_name"]

    aframe_spec = BuildingSpec.model_validate(fallback_parse("A-frame timber eco cabin")["spec"])
    aframe_audit = analyze(aframe_spec, detailed=True)["sustainability_audit"]
    assert "Glulam" in aframe_audit["advisories"]["blocks"]["spec_name"]


def test_multi_wing_footprints_and_groq_merge() -> None:
    l_parsed = fallback_parse("Design a 2-storey L-shaped modern sustainable villa with 3 bedrooms")
    l_spec = BuildingSpec.model_validate(l_parsed["spec"])
    assert l_spec.footprintShape == "L-shape"
    assert len(l_spec.wings) == 2

    u_parsed = fallback_parse("Build a U-shaped modern house with central terrace")
    u_spec = BuildingSpec.model_validate(u_parsed["spec"])
    assert u_spec.footprintShape == "U-shape"
    assert len(u_spec.wings) == 3

    t_parsed = fallback_parse("T-shaped modern bungalow 14m x 12m")
    t_spec = BuildingSpec.model_validate(t_parsed["spec"])
    assert t_spec.footprintShape == "T-shape"
    assert len(t_spec.wings) == 2

    # Ensure Groq multi-wing JSON payload merges cleanly with WingSpec validation
    groq_payload = {
        "footprintShape": "L-shape",
        "lengthM": 15,
        "widthM": 12,
        "hasBalconies": True,
        "hasRoofGarden": True,
        "wings": [
            {"x": 0, "z": -3.0, "widthM": 15, "depthM": 5.5, "floors": 2, "roofType": "Flat Slab"},
            {"x": -4.2, "z": 3.0, "widthM": 6.6, "depthM": 6.5, "floors": 2, "roofType": "Flat Slab"},
        ],
    }
    base = fallback_parse("Design a sustainable villa")
    merged = merge_model_output(base, groq_payload)
    m_spec = BuildingSpec.model_validate(merged["spec"])
    assert m_spec.footprintShape == "L-shape"
    assert len(m_spec.wings) == 2
    assert m_spec.balcony is True
    assert m_spec.rooftop_garden is True


def test_vaastu_climate_conventional_comparison_and_subsidies() -> None:
    spec = BuildingSpec.model_validate(fallback_parse(ACCEPTANCE_BRIEF)["spec"])
    audit = analyze(spec, detailed=True)["sustainability_audit"]

    vaastu = audit["vaastu"]
    assert 0 <= vaastu["score"] <= 100
    assert {"NE", "SE", "SW", "NW", "Center"}.issubset(vaastu["zones"].keys())
    assert len(vaastu["badges"]) >= 3
    assert len(audit["climate_advice"]) >= 3

    cmp = audit["conventional_comparison"]
    assert cmp["carbon_saved_kgco2e"] > 0
    assert cmp["trees_equivalent"] > 0
    assert 1.8 <= cmp["peak_cooling_drop_c"] <= 5.0
    assert 10 <= cmp["ac_energy_savings_pct"] <= 35
    assert 45 <= cmp["daylight_autonomy_pct"] <= 92
    assert cmp["carbon_passport"]["topsoil_preserved_tonnes"] > 0
    assert cmp["carbon_passport"]["cd_waste_diverted_pct"] > 0
    assert "Low-VOC" in cmp["carbon_passport"]["low_voc_iaq_status"]
    assert cmp["circularity"]["greywater_recycled_litres_yr"] > 0
    assert cmp["circularity"]["composter_kg_yr"] >= 180
    assert 24 <= cmp["circularity"]["closed_loop_water_savings_pct"] <= 54
    assert cmp["roi_and_subsidies"]["rating_tier"] in {"Certified", "Silver", "Gold", "Platinum"}
    assert 1 <= cmp["roi_and_subsidies"]["griha_stars"] <= 5
    assert "bps" in cmp["roi_and_subsidies"]["green_home_loan_discount"]
    assert cmp["roi_and_subsidies"]["pm_surya_ghar_subsidy_inr"] in {30_000, 60_000, 78_000}
    assert len(cmp["path_to_platinum"]) == 3
    assert len(audit["igbc_griha_readiness"]) == 5

    # Groq additive Vaastu fields merge without removing existing keys
    groq_vaastu = {
        "vaastuScore": 92,
        "vaastuZones": {"NE": "Custom NE portico entry + sump"},
        "vaastuNotes": ["NE portico harvests cool morning sun"],
        "climateAdvice": ["Apply SRI > 78 white cool-roof coating"],
    }
    merged = merge_model_output(fallback_parse("Design a courtyard house"), groq_vaastu)
    merged_spec = BuildingSpec.model_validate(merged["spec"])
    assert merged_spec.vaastuScore == 92
    assert merged_spec.vaastuZones["NE"] == "Custom NE portico entry + sump"


def test_calibrated_2026_indian_boq_rates_and_quantities() -> None:
    spec = BuildingSpec(
        floors=3,
        length=6,
        width=5,
        bedrooms=3,
        bathrooms=2,
        balcony=True,
        balcony_count=2,
        rooftop_garden=True,
        materials=MaterialSelection(
            cement="ppc",
            blocks="aac_block",
            steel="recycled_steel",
            insulation="mineral_wool",
            roofing="green_roof_system",
            glass="double_glazed",
        ),
    )
    res = analyze(spec, detailed=True)
    assert res["cost"]["labour_percent"] == pytest.approx(0.40)
    assert res["cost"]["labour"] == pytest.approx(res["cost"]["material_total"] * 0.40, abs=0.02)

    by_id = {item["material_id"]: item for item in res["quantities"]["items"]}
    assert by_id["green_roof_system"]["net"] == pytest.approx(30.0)
    assert 24.0 <= by_id["double_glazed"]["net"] <= 28.0
    assert 95.0 <= by_id["mineral_wool"]["net"] <= 115.0

    assert by_id["ppc"]["unit_price"] == pytest.approx(7.6)
    assert by_id["aac_block"]["unit_price"] == pytest.approx(65.0)
    assert by_id["recycled_steel"]["unit_price"] == pytest.approx(72.0)
    assert by_id["river_sand"]["unit_price"] == pytest.approx(1750.0)
    assert by_id["coarse_aggregate"]["unit_price"] == pytest.approx(1450.0)
    assert by_id["double_glazed"]["unit_price"] == pytest.approx(4800.0)
    assert by_id["interior_paint"]["unit_price"] == pytest.approx(240.0)
    assert by_id["green_roof_system"]["unit_price"] == pytest.approx(1350.0)
    assert by_id["mineral_wool"]["unit_price"] == pytest.approx(420.0)


