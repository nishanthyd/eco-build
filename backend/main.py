"""FastAPI entrypoint for ECOBUILD AI."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend import database
from backend.ai_processor import (
    parse_floorplan_image,
    parse_requirements,
    provider_name,
    resolve_keys,
)
from backend.analysis import analyze
from backend.material_recommender import recommend
from backend.materials_data import dataset, ensure_selection
from backend.models import (
    BuildingSpec,
    FloorplanParseRequest,
    MaterialSelection,
    ParseRequest,
    ProjectIn,
    ProjectRename,
)
from backend.optimiser import optimise
from backend.p5_synthesizer import synthesize_p5_code

ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT_DIR / "frontend"

load_dotenv(ROOT_DIR / ".env")


@asynccontextmanager
async def lifespan(_: FastAPI):
    database.init_db()
    yield


app = FastAPI(
    title="ECOBUILD AI API",
    version="2.0.0",
    description="AI-powered sustainable architectural design, floorplan-to-3D, and Pareto optimisation.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _validate_spec_materials(spec: BuildingSpec) -> None:
    try:
        ensure_selection(spec.materials)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def compute_baseline_spec(spec: BuildingSpec) -> BuildingSpec:
    """Conventional material baseline with the same geometry and programme."""
    conventional = MaterialSelection(
        cement="opc",
        blocks="clay_brick",
        steel="conventional_steel",
        insulation="insulation_none",
        roofing="rcc_finish",
        glass="single_glazed",
    )
    return spec.model_copy(update={"rooftop_garden": False, "materials": conventional})


def compute_baseline_summary(spec: BuildingSpec) -> dict:
    baseline_spec = compute_baseline_spec(spec)
    baseline = analyze(baseline_spec, detailed=False)
    return {
        "spec": baseline_spec.model_dump(),
        "cost_total": baseline["cost"]["total"],
        "carbon_total_kgco2e": baseline["carbon"]["total_kgco2e"],
        "thermal_q_w": baseline["thermal"]["q_conduction_w"],
        "waste_cost": baseline["waste"]["waste_cost"],
        "label": "Conventional baseline (OPC, clay brick, conventional steel, uninsulated, single glazing)",
    }


@app.get("/api/health")
def health(
    x_google_api_key: str | None = Header(default=None),
    x_groq_api_key: str | None = Header(default=None),
) -> dict:
    g_key, q_key = resolve_keys(x_google_api_key, x_groq_api_key)
    return {
        "status": "ok",
        "ai_provider": provider_name(x_google_api_key, x_groq_api_key),
        "gemini_connected": bool(g_key),
        "groq_connected": bool(q_key),
        "dataset_version": dataset()["meta"]["version"],
    }


@app.get("/api/materials")
def get_materials() -> dict:
    return dataset()


@app.post("/api/parse-floorplan")
async def parse_floorplan(
    request: FloorplanParseRequest,
    x_google_api_key: str | None = Header(default=None),
) -> dict:
    try:
        result = await parse_floorplan_image(
            image_base64=request.image_base64,
            mime_type=request.mime_type,
            brief=request.brief,
            google_api_key=x_google_api_key,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gemini Vision extraction failed: {exc}") from exc

    if result.get("spec"):
        spec = BuildingSpec.model_validate(result["spec"])
        _validate_spec_materials(spec)
        result["analysis"] = analyze(spec, detailed=True)
        result["baseline"] = compute_baseline_summary(spec)
    return result


@app.post("/api/parse")
async def parse_brief(
    request: ParseRequest,
    x_google_api_key: str | None = Header(default=None),
    x_groq_api_key: str | None = Header(default=None),
) -> dict:
    parsed = await parse_requirements(
        request.brief,
        floorplan_json=request.floorplan_json,
        google_api_key=x_google_api_key,
        groq_api_key=x_groq_api_key,
    )
    spec = BuildingSpec.model_validate(parsed["spec"])
    _validate_spec_materials(spec)
    analysis = analyze(spec, detailed=True)
    baseline = compute_baseline_summary(spec)
    return {
        **parsed,
        "analysis": analysis,
        "baseline": baseline,
    }


@app.post("/api/analyze")
def analyze_design(spec: BuildingSpec) -> dict:
    _validate_spec_materials(spec)
    analysis = analyze(spec, detailed=True)
    baseline = compute_baseline_summary(spec)
    recommendations = recommend(spec)
    synth = synthesize_p5_code(spec)
    return {
        "analysis": analysis,
        "baseline": baseline,
        "recommendations": recommendations,
        "p5jsCode": synth["p5jsCode"],
        "lineByLineBreakdown": synth["lineByLineBreakdown"],
    }


@app.post("/api/recommendations")
def get_recommendations(spec: BuildingSpec) -> dict:
    _validate_spec_materials(spec)
    return recommend(spec)


@app.post("/api/optimise")
async def optimise_design(spec: BuildingSpec) -> dict:
    _validate_spec_materials(spec)
    result = await run_in_threadpool(optimise, spec)
    if result.get("feasible") and result.get("alternatives"):
        for alt in result["alternatives"]:
            alt_spec = BuildingSpec.model_validate(alt["spec"])
            # Upgrade balanced alternative with RWH + Solar PV when total stays inside budget
            if alt["id"] == "balanced":
                upgraded = alt_spec.model_copy(
                    update={"rainwater_harvesting": True, "solar_pv": True}
                )
                upgraded_analysis = analyze(upgraded, detailed=True)
                audit = upgraded_analysis["sustainability_audit"]
                if audit["budget_check"]["within_budget_with_addons"]:
                    alt["spec"] = upgraded.model_dump()
                    alt["sustainability_score"] = audit["sustainability_score"]
                    alt["why"] += (
                        f" Includes Rainwater Harvesting & {audit['solar_pv']['recommended_kw']:g} kWp Solar PV "
                        f"within budget (Sustainability Score: {audit['sustainability_score']}/100)."
                    )
                    continue
            alt["sustainability_score"] = analyze(alt_spec, detailed=True)["sustainability_audit"]["sustainability_score"]
    return result


@app.get("/api/dashboard")
def get_dashboard() -> dict:
    summary = database.dashboard_summary()
    return {
        **summary,
        "ai_provider": provider_name(),
    }


@app.get("/api/projects")
def get_projects() -> dict:
    projects = database.list_projects()
    summary = database.dashboard_summary()
    return {
        "projects": projects,
        "summary": {
            "project_count": summary["project_count"],
            "total_carbon_saved_kgco2e": summary["total_carbon_saved_kgco2e"],
            "within_budget_count": summary["within_budget_count"],
        },
    }


@app.get("/api/projects/{project_id}")
def get_project(project_id: str) -> dict:
    project = database.get_project(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


@app.post("/api/projects", status_code=201)
def create_project(payload: ProjectIn) -> dict:
    _validate_spec_materials(payload.spec)
    analysis = payload.analysis or analyze(payload.spec, detailed=True)
    baseline_carbon = payload.baseline_carbon
    if baseline_carbon is None:
        baseline_carbon = compute_baseline_summary(payload.spec)["carbon_total_kgco2e"]
    current_carbon = payload.current_carbon
    if current_carbon is None:
        current_carbon = analysis["carbon"]["total_kgco2e"]
    return database.create_project(
        name=payload.name,
        spec=payload.spec.model_dump(),
        analysis=analysis,
        optimisation=payload.optimisation,
        baseline_carbon=baseline_carbon,
        current_carbon=current_carbon,
    )


@app.put("/api/projects/{project_id}")
def update_project(project_id: str, payload: ProjectIn) -> dict:
    _validate_spec_materials(payload.spec)
    analysis = payload.analysis or analyze(payload.spec, detailed=True)
    baseline_carbon = payload.baseline_carbon
    if baseline_carbon is None:
        baseline_carbon = compute_baseline_summary(payload.spec)["carbon_total_kgco2e"]
    current_carbon = payload.current_carbon
    if current_carbon is None:
        current_carbon = analysis["carbon"]["total_kgco2e"]
    updated = database.update_project(
        project_id,
        name=payload.name,
        spec=payload.spec.model_dump(),
        analysis=analysis,
        optimisation=payload.optimisation,
        baseline_carbon=baseline_carbon,
        current_carbon=current_carbon,
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return updated


@app.patch("/api/projects/{project_id}")
def rename_project(project_id: str, payload: ProjectRename) -> dict:
    renamed = database.rename_project(project_id, payload.name)
    if renamed is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return renamed


@app.delete("/api/projects/{project_id}")
def delete_project(project_id: str) -> dict:
    deleted = database.delete_project(project_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Project not found.")
    return {"deleted": True, "id": project_id}


if FRONTEND_DIR.exists():
    for folder in ("css", "js", "assets"):
        target = FRONTEND_DIR / folder
        if target.exists():
            app.mount(f"/{folder}", StaticFiles(directory=str(target)), name=folder)

    @app.get("/", include_in_schema=False)
    def serve_index() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "index.html")

    @app.get("/index.html", include_in_schema=False)
    def serve_index_html() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "index.html")

    @app.get("/studio.html", include_in_schema=False)
    def serve_studio() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "studio.html")

    @app.get("/projects.html", include_in_schema=False)
    def serve_projects() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "projects.html")
