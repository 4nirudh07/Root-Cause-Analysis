"""Smoke tests for all FastAPI endpoints."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.app.main import app


def test_api_endpoints_happy_path():
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["data_mode"] == "SIMULATED DATA"

        r = client.get("/api/scenario")
        assert r.status_code == 200
        assert r.json()["simulated_data"] is True

        ov = client.get("/api/overview")
        assert ov.status_code == 200
        ov_json = ov.json()
        assert ov_json["kpis"]["total_units"] == 5000
        sample_uid = ov_json["sample_defective_units"][0]["unit_id"]

        lin = client.get(f"/api/lineage/{sample_uid}")
        assert lin.status_code == 200
        assert len(lin.json()["nodes"]) >= 3

        assert client.get("/api/lineage/U999999").status_code == 404

        naive = client.get("/api/rank/naive")
        assert naive.status_code == 200
        assert len(naive.json()["ranked_factors"]) > 0

        corr = client.get("/api/rank/corrected")
        assert corr.status_code == 200
        assert corr.json()["supported_discrete_causes"][0]["factor"] == "lot=LOT-2026-0141"

        cf = client.get("/api/counterfactual", params={"factor": "lot=LOT-2026-0141"})
        assert cf.status_code == 200
        assert cf.json()["model_counterfactual_rate"] < cf.json()["current_overall_rate"]

        ev = client.get("/api/evidence", params={"factor": "lot=LOT-2026-0141"})
        assert ev.status_code == 200
        assert len(ev.json()["raw_material_rows"]) >= 1
        assert len(ev.json()["furnace_rows"]) >= 1
        assert len(ev.json()["assembly_qc_rows"]) >= 1
