"""FastAPI application for RootTrace (IND06).

Endpoints:
  GET  /api/health
  GET  /api/scenario
  POST /api/scenario/regenerate
  GET  /api/overview
  GET  /api/lineage/{unit_id}
  GET  /api/rank/naive
  GET  /api/rank/corrected
  GET  /api/counterfactual?factor=...
  GET  /api/evidence?factor=...
  GET  /api/benchmark
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from io import BytesIO
from typing import Literal

import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .service import store

REQUIRED_COLUMNS = {
    "raw_material": {"lot_id", "supplier", "received_at", "moisture_pct", "carbon_pct"},
    "furnace": {"heat_id", "furnace_id", "lot_ids", "start_time", "end_time", "peak_temp", "cooling_rate"},
    "assembly_qc": {"unit_id", "line", "shift", "operator", "heat_id", "ts", "torque", "inspection", "defect_type"},
}


async def _parse_uploaded_csv(file: UploadFile, name: str) -> pd.DataFrame:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail=f"{name}.csv is empty.")
    try:
        df = pd.read_csv(BytesIO(raw), dtype=str, keep_default_na=False)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse {name}.csv: {exc}") from exc
    missing = sorted(REQUIRED_COLUMNS[name] - set(df.columns))
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"{name}.csv is missing required columns: {', '.join(missing)}",
        )
    return df


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Warm up default scenario cache on startup so first UI request is instant
    store.ensure_loaded()
    yield


app = FastAPI(
    title="RootTrace API",
    description="Cross-System Root-Cause Analysis for Multi-Stage Production Defects (IND06). SIMULATED DATA ONLY.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RegenerateRequest(BaseModel):
    mode: Literal["default", "random"] = "default"
    seed: int | None = Field(default=None, ge=0, le=999999)
    confounder_strength: float | None = Field(default=None, ge=0.1, le=0.95)
    true_cause_log_odds: float | None = Field(default=None, ge=0.4, le=4.0)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "RootTrace", "data_mode": "SIMULATED DATA"}


@app.get("/api/scenario")
def get_scenario() -> dict:
    return store.get_scenario_info()


@app.post("/api/scenario/regenerate")
def regenerate_scenario(req: RegenerateRequest | None = None) -> dict:
    payload = req or RegenerateRequest()
    return store.regenerate(
        mode=payload.mode,
        seed=payload.seed,
        confounder_strength=payload.confounder_strength,
        true_cause_log_odds=payload.true_cause_log_odds,
    )


@app.get("/api/overview")
def get_overview() -> dict:
    return store.ensure_loaded().overview


@app.get("/api/lineage/{unit_id}")
def get_lineage(unit_id: str) -> dict:
    res = store.ensure_loaded().lineage_for_unit(unit_id)
    if res is None:
        raise HTTPException(status_code=404, detail=f"Unit '{unit_id}' not found.")
    return res


@app.get("/api/rank/naive")
def get_naive_ranking() -> dict:
    return store.ensure_loaded().naive


@app.get("/api/rank/corrected")
def get_corrected_ranking() -> dict:
    return store.ensure_loaded().public_corrected()


@app.get("/api/counterfactual")
def get_counterfactual(
    factor: str = Query(..., description="Factor key, e.g. lot=LOT-2026-0141 or cooling_rate"),
) -> dict:
    res = store.ensure_loaded().counterfactual_for(factor)
    if not res.get("found"):
        raise HTTPException(status_code=404, detail=res.get("message", "Factor not found."))
    return res


@app.get("/api/evidence")
def get_evidence(
    factor: str = Query(..., description="Factor key, e.g. lot=LOT-2026-0141"),
    max_rows: int = Query(default=12, ge=1, le=50),
) -> dict:
    res = store.ensure_loaded().evidence_for(factor, max_rows=max_rows)
    if not res.get("found"):
        raise HTTPException(status_code=404, detail=f"Factor '{factor}' not found.")
    return res


@app.post("/api/upload")
async def upload_csvs(
    raw_material: UploadFile = File(...),
    furnace: UploadFile = File(...),
    assembly_qc: UploadFile = File(...),
) -> dict:
    rm_df = await _parse_uploaded_csv(raw_material, "raw_material")
    fu_df = await _parse_uploaded_csv(furnace, "furnace")
    aq_df = await _parse_uploaded_csv(assembly_qc, "assembly_qc")
    try:
        return store.load_uploaded(rm_df, fu_df, aq_df, label="uploaded-csv")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/benchmark")
def get_benchmark(
    n_scenarios: int = Query(default=30, ge=5, le=60),
    force: bool = Query(default=False),
) -> dict:
    return store.get_benchmark(n_scenarios=n_scenarios, force=force)
