"""SQLite persistence for ECOBUILD AI saved projects."""

from __future__ import annotations

import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "data" / "ecobuild.db"


def get_db_path() -> Path:
    override = os.getenv("ECOBUILD_DB", "").strip()
    if override:
        return Path(override)
    return DEFAULT_DB_PATH


def _connect() -> sqlite3.Connection:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create the projects table if it does not already exist."""
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                building_type TEXT NOT NULL,
                floors INTEGER NOT NULL,
                length REAL NOT NULL,
                width REAL NOT NULL,
                budget REAL NOT NULL,
                estimated_cost REAL,
                baseline_carbon REAL,
                current_carbon REAL,
                carbon_saved REAL,
                spec_json TEXT NOT NULL,
                analysis_json TEXT,
                optimisation_json TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "building_type": row["building_type"],
        "floors": row["floors"],
        "length": row["length"],
        "width": row["width"],
        "budget": row["budget"],
        "estimated_cost": row["estimated_cost"],
        "baseline_carbon": row["baseline_carbon"],
        "current_carbon": row["current_carbon"],
        "carbon_saved": row["carbon_saved"],
        "spec": json.loads(row["spec_json"]),
        "analysis": json.loads(row["analysis_json"]) if row["analysis_json"] else None,
        "optimisation": json.loads(row["optimisation_json"]) if row["optimisation_json"] else None,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_projects() -> list[dict[str, Any]]:
    init_db()
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM projects ORDER BY updated_at DESC, created_at DESC"
        ).fetchall()
    return [_row_to_dict(row) for row in rows]


def get_project(project_id: str) -> dict[str, Any] | None:
    init_db()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    return _row_to_dict(row) if row else None


def _compute_carbon_saved(baseline_carbon: float | None, current_carbon: float | None) -> float:
    if baseline_carbon is None or current_carbon is None:
        return 0.0
    return round(float(baseline_carbon) - float(current_carbon), 3)


def create_project(
    *,
    name: str,
    spec: dict[str, Any],
    analysis: dict[str, Any] | None,
    optimisation: dict[str, Any] | None,
    baseline_carbon: float | None,
    current_carbon: float | None,
) -> dict[str, Any]:
    init_db()
    project_id = str(uuid.uuid4())[:8]
    now = _utc_now()
    estimated_cost = None
    if analysis and isinstance(analysis.get("cost"), dict):
        estimated_cost = analysis["cost"].get("total")
    if current_carbon is None and analysis and isinstance(analysis.get("carbon"), dict):
        current_carbon = analysis["carbon"].get("total_kgco2e")
    carbon_saved = _compute_carbon_saved(baseline_carbon, current_carbon)

    with _connect() as conn:
        conn.execute(
            """
            INSERT INTO projects (
                id, name, building_type, floors, length, width, budget,
                estimated_cost, baseline_carbon, current_carbon, carbon_saved,
                spec_json, analysis_json, optimisation_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                name.strip(),
                spec.get("building_type", "residential"),
                int(spec.get("floors", 2)),
                float(spec.get("length", 10)),
                float(spec.get("width", 8)),
                float(spec.get("budget", 3500000)),
                estimated_cost,
                baseline_carbon,
                current_carbon,
                carbon_saved,
                json.dumps(spec),
                json.dumps(analysis) if analysis is not None else None,
                json.dumps(optimisation) if optimisation is not None else None,
                now,
                now,
            ),
        )
        conn.commit()
    created = get_project(project_id)
    assert created is not None
    return created


def update_project(
    project_id: str,
    *,
    name: str,
    spec: dict[str, Any],
    analysis: dict[str, Any] | None,
    optimisation: dict[str, Any] | None,
    baseline_carbon: float | None,
    current_carbon: float | None,
) -> dict[str, Any] | None:
    init_db()
    existing = get_project(project_id)
    if existing is None:
        return None
    now = _utc_now()
    estimated_cost = None
    if analysis and isinstance(analysis.get("cost"), dict):
        estimated_cost = analysis["cost"].get("total")
    if current_carbon is None and analysis and isinstance(analysis.get("carbon"), dict):
        current_carbon = analysis["carbon"].get("total_kgco2e")
    carbon_saved = _compute_carbon_saved(baseline_carbon, current_carbon)

    with _connect() as conn:
        conn.execute(
            """
            UPDATE projects SET
                name = ?, building_type = ?, floors = ?, length = ?, width = ?, budget = ?,
                estimated_cost = ?, baseline_carbon = ?, current_carbon = ?, carbon_saved = ?,
                spec_json = ?, analysis_json = ?, optimisation_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                name.strip(),
                spec.get("building_type", "residential"),
                int(spec.get("floors", 2)),
                float(spec.get("length", 10)),
                float(spec.get("width", 8)),
                float(spec.get("budget", 3500000)),
                estimated_cost,
                baseline_carbon,
                current_carbon,
                carbon_saved,
                json.dumps(spec),
                json.dumps(analysis) if analysis is not None else None,
                json.dumps(optimisation) if optimisation is not None else None,
                now,
                project_id,
            ),
        )
        conn.commit()
    return get_project(project_id)


def rename_project(project_id: str, name: str) -> dict[str, Any] | None:
    init_db()
    existing = get_project(project_id)
    if existing is None:
        return None
    now = _utc_now()
    with _connect() as conn:
        conn.execute(
            "UPDATE projects SET name = ?, updated_at = ? WHERE id = ?",
            (name.strip(), now, project_id),
        )
        conn.commit()
    return get_project(project_id)


def delete_project(project_id: str) -> bool:
    init_db()
    with _connect() as conn:
        cursor = conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        conn.commit()
    return cursor.rowcount > 0


def dashboard_summary() -> dict[str, Any]:
    projects = list_projects()
    total_saved = sum(max(0.0, float(p.get("carbon_saved") or 0.0)) for p in projects)
    within_budget_count = sum(
        1
        for p in projects
        if p.get("analysis") and p["analysis"].get("cost", {}).get("within_budget")
    )
    return {
        "project_count": len(projects),
        "total_carbon_saved_kgco2e": round(total_saved, 2),
        "within_budget_count": within_budget_count,
        "recent_projects": projects[:4],
    }
