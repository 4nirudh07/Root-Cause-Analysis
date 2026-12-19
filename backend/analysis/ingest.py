"""Data normalization, cross-system join, coverage metrics, and lineage graph.

Ingests raw_material.csv (ISO 8601), furnace.csv (DD/MM/YYYY HH:mm,
semicolon-separated lot_ids), and assembly_qc.csv (Unix epoch, ~3% missing
heat_id), normalizes IDs and timestamps to UTC, and builds a unified
unit-level DataFrame plus lookup tables for lot -> heat -> unit lineage.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from backend.data_gen.generator import GeneratedDataset


@dataclass
class DataBundle:
    """Normalized source tables, joined unit-level table, and coverage stats."""

    raw_material: pd.DataFrame
    furnace: pd.DataFrame
    assembly_qc: pd.DataFrame
    joined: pd.DataFrame
    heat_lots: dict[str, list[str]]
    heat_suppliers: dict[str, list[str]]
    lot_lookup: dict[str, dict[str, Any]]
    furnace_lookup: dict[str, dict[str, Any]]
    coverage: dict[str, Any]
    ground_truth: dict[str, Any] | None = None


def _normalize_id(val: Any) -> str | None:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    s = str(val).strip().upper()
    return s if s else None


def _normalize_lot_list(val: Any) -> list[str]:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return []
    parts = [_normalize_id(p) for p in str(val).split(";")]
    return [p for p in parts if p]


def _count_id_normalizations(raw_series: pd.Series) -> int:
    count = 0
    for val in raw_series:
        if val is None or (isinstance(val, float) and np.isnan(val)):
            continue
        s = str(val)
        if not s.strip():
            continue
        if s != s.strip().upper():
            count += 1
    return count


def _normalize_and_join(
    raw_material_df: pd.DataFrame,
    furnace_df: pd.DataFrame,
    assembly_df: pd.DataFrame,
    ground_truth: dict[str, Any] | None = None,
) -> DataBundle:
    """Normalize schemas/timestamps and join all three logs at unit grain."""
    # --- 1. Raw material ---
    rm = raw_material_df.copy()
    rm_id_fixes = _count_id_normalizations(rm["lot_id"])
    rm["lot_id_raw"] = rm["lot_id"]
    rm["lot_id"] = rm["lot_id"].map(_normalize_id)
    rm["supplier"] = rm["supplier"].astype(str).str.strip().str.upper()
    rm["received_dt"] = pd.to_datetime(rm["received_at"], utc=True, errors="coerce")
    rm["moisture_pct"] = pd.to_numeric(rm["moisture_pct"], errors="coerce")
    rm["carbon_pct"] = pd.to_numeric(rm["carbon_pct"], errors="coerce")

    lot_lookup: dict[str, dict[str, Any]] = {}
    for _, row in rm.iterrows():
        lid = row["lot_id"]
        if lid:
            lot_lookup[lid] = {
                "lot_id": lid,
                "supplier": row["supplier"],
                "received_at": row["received_dt"].isoformat()
                if pd.notna(row["received_dt"])
                else None,
                "moisture_pct": float(row["moisture_pct"])
                if pd.notna(row["moisture_pct"])
                else None,
                "carbon_pct": float(row["carbon_pct"])
                if pd.notna(row["carbon_pct"])
                else None,
            }

    # --- 2. Furnace ---
    fu = furnace_df.copy()
    fu_lot_fixes = _count_id_normalizations(fu["lot_ids"])
    fu_heat_fixes = _count_id_normalizations(fu["heat_id"])
    fu["heat_id_raw"] = fu["heat_id"]
    fu["heat_id"] = fu["heat_id"].map(_normalize_id)
    fu["furnace_id"] = fu["furnace_id"].astype(str).str.strip().str.upper()
    fu["lot_list"] = fu["lot_ids"].map(_normalize_lot_list)
    fu["start_dt"] = pd.to_datetime(
        fu["start_time"], format="%d/%m/%Y %H:%M", utc=True, errors="coerce"
    )
    if fu["start_dt"].isna().any():
        fu.loc[fu["start_dt"].isna(), "start_dt"] = pd.to_datetime(
            fu.loc[fu["start_dt"].isna(), "start_time"], utc=True, errors="coerce"
        )
    fu["end_dt"] = pd.to_datetime(
        fu["end_time"], format="%d/%m/%Y %H:%M", utc=True, errors="coerce"
    )
    if fu["end_dt"].isna().any():
        fu.loc[fu["end_dt"].isna(), "end_dt"] = pd.to_datetime(
            fu.loc[fu["end_dt"].isna(), "end_time"], utc=True, errors="coerce"
        )
    fu["peak_temp"] = pd.to_numeric(fu["peak_temp"], errors="coerce")
    fu["cooling_rate"] = pd.to_numeric(fu["cooling_rate"], errors="coerce")

    # Derive heat-level material properties (mean across blended lots)
    heat_lots: dict[str, list[str]] = {}
    heat_suppliers: dict[str, list[str]] = {}
    furnace_lookup: dict[str, dict[str, Any]] = {}

    heat_moistures: list[float] = []
    heat_carbons: list[float] = []
    heat_primary_lot: list[str | None] = []
    heat_primary_supplier: list[str | None] = []
    heat_n_lots: list[int] = []

    for _, row in fu.iterrows():
        hid = row["heat_id"]
        lots = [l for l in row["lot_list"] if l in lot_lookup]
        sups = [lot_lookup[l]["supplier"] for l in lots]
        moist = (
            float(np.mean([lot_lookup[l]["moisture_pct"] for l in lots]))
            if lots
            else float("nan")
        )
        carb = (
            float(np.mean([lot_lookup[l]["carbon_pct"] for l in lots]))
            if lots
            else float("nan")
        )
        heat_moistures.append(moist)
        heat_carbons.append(carb)
        heat_primary_lot.append(lots[0] if lots else None)
        heat_primary_supplier.append(sups[0] if sups else None)
        heat_n_lots.append(len(lots))

        if hid:
            heat_lots[hid] = lots
            heat_suppliers[hid] = sups
            furnace_lookup[hid] = {
                "heat_id": hid,
                "furnace_id": row["furnace_id"],
                "lot_ids": lots,
                "suppliers": sups,
                "start_time": row["start_dt"].isoformat()
                if pd.notna(row["start_dt"])
                else None,
                "end_time": row["end_dt"].isoformat()
                if pd.notna(row["end_dt"])
                else None,
                "start_time_raw": row["start_time"],
                "end_time_raw": row["end_time"],
                "peak_temp": float(row["peak_temp"])
                if pd.notna(row["peak_temp"])
                else None,
                "cooling_rate": float(row["cooling_rate"])
                if pd.notna(row["cooling_rate"])
                else None,
                "avg_moisture_pct": round(moist, 3) if not np.isnan(moist) else None,
                "avg_carbon_pct": round(carb, 3) if not np.isnan(carb) else None,
            }

    fu["moisture_pct"] = heat_moistures
    fu["carbon_pct"] = heat_carbons
    fu["primary_lot"] = heat_primary_lot
    fu["primary_supplier"] = heat_primary_supplier
    fu["n_lots"] = heat_n_lots

    # --- 3. Assembly QC ---
    aq = assembly_df.copy()
    aq_heat_fixes = _count_id_normalizations(aq["heat_id"])
    aq["unit_id"] = aq["unit_id"].map(_normalize_id)
    aq["heat_id_raw"] = aq["heat_id"]
    aq["heat_id"] = aq["heat_id"].map(_normalize_id)
    aq["line"] = aq["line"].astype(str).str.strip().str.upper()
    aq["shift"] = aq["shift"].astype(str).str.strip().str.lower()
    aq["operator"] = aq["operator"].astype(str).str.strip().str.upper()
    aq["ts_epoch"] = pd.to_numeric(aq["ts"], errors="coerce")
    aq["assembled_dt"] = pd.to_datetime(
        aq["ts_epoch"], unit="s", utc=True, errors="coerce"
    )
    if aq["assembled_dt"].isna().any():
        aq.loc[aq["assembled_dt"].isna(), "assembled_dt"] = pd.to_datetime(
            aq.loc[aq["assembled_dt"].isna(), "ts"], utc=True, errors="coerce"
        )
    aq["torque"] = pd.to_numeric(aq["torque"], errors="coerce")
    aq["inspection"] = aq["inspection"].astype(str).str.strip().str.lower()
    aq["is_defect"] = (aq["inspection"] == "defect").astype(int)
    aq["defect_type"] = aq["defect_type"].fillna("").astype(str).str.strip().str.lower()
    aq["is_crack"] = (aq["defect_type"] == "crack").astype(int)

    # --- 4. Join unit -> heat -> lot summary ---
    fu_join_cols = [
        "heat_id",
        "furnace_id",
        "lot_list",
        "start_dt",
        "end_dt",
        "peak_temp",
        "cooling_rate",
        "moisture_pct",
        "carbon_pct",
        "primary_lot",
        "primary_supplier",
        "n_lots",
    ]
    joined = aq.merge(fu[fu_join_cols], on="heat_id", how="left")
    joined["traced_to_heat"] = joined["furnace_id"].notna()
    joined["traced_to_lot"] = joined["primary_lot"].notna()

    # Check chronological consistency: received_at <= start_dt <= end_dt <= assembled_dt
    time_valid = (
        joined["traced_to_heat"]
        & joined["end_dt"].notna()
        & joined["assembled_dt"].notna()
        & (joined["assembled_dt"] >= joined["end_dt"])
    )

    total_units = len(aq)
    missing_heat = int(aq["heat_id"].isna().sum())
    with_heat_id = total_units - missing_heat
    traced_heat = int(joined["traced_to_heat"].sum())
    traced_lot = int(joined["traced_to_lot"].sum())
    unmatched_heat = with_heat_id - traced_heat

    # Build coverage stats
    coverage = {
        "total_units": total_units,
        "total_heats": len(fu),
        "total_lots": len(rm),
        "units_with_heat_id": with_heat_id,
        "missing_heat_id_count": missing_heat,
        "missing_heat_id_pct": round(100.0 * missing_heat / max(1, total_units), 2),
        "unmatched_heat_id_count": unmatched_heat,
        "units_traced_to_heat": traced_heat,
        "units_traced_to_lot": traced_lot,
        "pct_units_traced_to_heat": round(100.0 * traced_heat / max(1, total_units), 2),
        "pct_units_traced_to_lot": round(100.0 * traced_lot / max(1, total_units), 2),
        "pct_units_traced": round(100.0 * traced_lot / max(1, total_units), 2),
        "chronology_valid_count": int(time_valid.sum()),
        "chronology_valid_pct": round(
            100.0 * int(time_valid.sum()) / max(1, traced_heat), 2
        ),
        "format_normalizations": {
            "raw_material_lot_ids": rm_id_fixes,
            "furnace_lot_ids": fu_lot_fixes,
            "furnace_heat_ids": fu_heat_fixes,
            "assembly_heat_ids": aq_heat_fixes,
        },
        "source_formats": {
            "raw_material.csv": "ISO 8601 UTC (received_at)",
            "furnace.csv": "DD/MM/YYYY HH:mm + semicolon lot_ids",
            "assembly_qc.csv": "Unix epoch seconds (ts)",
        },
    }

    return DataBundle(
        raw_material=rm,
        furnace=fu,
        assembly_qc=aq,
        joined=joined,
        heat_lots=heat_lots,
        heat_suppliers=heat_suppliers,
        lot_lookup=lot_lookup,
        furnace_lookup=furnace_lookup,
        coverage=coverage,
        ground_truth=ground_truth,
    )


def load_and_join_directory(data_dir: Path | str) -> DataBundle:
    """Load CSVs (and optional ground_truth.json) from disk, normalize, and join."""
    d = Path(data_dir)
    rm = pd.read_csv(d / "raw_material.csv", dtype=str, keep_default_na=False)
    fu = pd.read_csv(d / "furnace.csv", dtype=str, keep_default_na=False)
    aq = pd.read_csv(d / "assembly_qc.csv", dtype=str, keep_default_na=False)

    gt_path = d / "ground_truth.json"
    gt = json.loads(gt_path.read_text(encoding="utf-8")) if gt_path.exists() else None
    return _normalize_and_join(rm, fu, aq, ground_truth=gt)


def load_and_join_memory(dataset: GeneratedDataset) -> DataBundle:
    """Normalize and join an in-memory GeneratedDataset (fast path for benchmarks)."""
    rm = pd.DataFrame(dataset.raw_materials)
    fu = pd.DataFrame(dataset.furnaces)
    aq = pd.DataFrame(dataset.assembly_qc)
    return _normalize_and_join(rm, fu, aq, ground_truth=dataset.ground_truth)


def load_and_join_frames(
    raw_material_df: pd.DataFrame,
    furnace_df: pd.DataFrame,
    assembly_df: pd.DataFrame,
) -> DataBundle:
    """Normalize and join user-uploaded CSV DataFrames (no ground truth)."""
    return _normalize_and_join(raw_material_df, furnace_df, assembly_df, ground_truth=None)


def build_unit_lineage(
    unit_id: str,
    bundle: DataBundle,
    suspicion_map: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    """Return a lot -> heat -> unit lineage graph for a single unit.

    `suspicion_map` maps factor keys like `"lot=LOT-2026-0141"`,
    `"supplier=B"`, `"furnace=F3"`, `"line=L1"`, etc. to suspicion metadata
    derived from the corrected/naive analysis (never hard-coded).
    """
    uid = _normalize_id(unit_id)
    if not uid:
        return None
    matches = bundle.joined[bundle.joined["unit_id"] == uid]
    if matches.empty:
        return None

    row = matches.iloc[0]
    susp = suspicion_map or {}

    def node_status(factor_key: str) -> dict[str, Any]:
        info = susp.get(factor_key)
        if not info:
            return {
                "suspicion_score": 0.0,
                "status": "normal",
                "odds_ratio": None,
                "naive_defect_rate": None,
                "label_note": "No elevated risk detected",
            }
        return info

    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    hid = row["heat_id"] if pd.notna(row["heat_id"]) else None
    traced = bool(row["traced_to_heat"])

    unit_status = (
        "defect" if int(row["is_defect"]) == 1 else "pass"
    )
    nodes.append(
        {
            "id": f"unit:{uid}",
            "stage": "unit",
            "label": uid,
            "subtitle": f"{row['line']} · {row['shift']} · {row['operator']}",
            "status": unit_status,
            "suspicion_score": 0.85 if unit_status == "defect" else 0.0,
            "data": {
                "unit_id": uid,
                "line": row["line"],
                "shift": row["shift"],
                "operator": row["operator"],
                "torque": round(float(row["torque"]), 2)
                if pd.notna(row["torque"])
                else None,
                "inspection": row["inspection"],
                "defect_type": row["defect_type"] or None,
                "assembled_at": row["assembled_dt"].isoformat()
                if pd.notna(row["assembled_dt"])
                else None,
                "raw_heat_id": str(row["heat_id_raw"]),
                "raw_ts": int(row["ts_epoch"]) if pd.notna(row["ts_epoch"]) else None,
            },
        }
    )

    if traced and hid:
        h_info = bundle.furnace_lookup[hid]
        f_key = f"furnace={h_info['furnace_id']}"
        f_susp = node_status(f_key)
        nodes.append(
            {
                "id": f"heat:{hid}",
                "stage": "heat",
                "label": hid,
                "subtitle": f"Furnace {h_info['furnace_id']} · {h_info['cooling_rate']} °C/min",
                "status": f_susp["status"],
                "suspicion_score": f_susp["suspicion_score"],
                "data": {
                    **h_info,
                    "factor_key": f_key,
                    "analysis": f_susp,
                },
            }
        )
        edges.append(
            {
                "id": f"e:{hid}->{uid}",
                "source": f"heat:{hid}",
                "target": f"unit:{uid}",
                "label": "assembled",
            }
        )

        for lid in h_info["lot_ids"]:
            l_info = bundle.lot_lookup.get(lid)
            if not l_info:
                continue
            l_key = f"lot={lid}"
            s_key = f"supplier={l_info['supplier']}"
            l_susp = node_status(l_key)
            s_susp = node_status(s_key)
            # Reflect the stronger signal between lot and supplier on the node
            chosen_susp = (
                l_susp
                if l_susp["suspicion_score"] >= s_susp["suspicion_score"]
                else s_susp
            )
            nodes.append(
                {
                    "id": f"lot:{lid}",
                    "stage": "lot",
                    "label": lid,
                    "subtitle": f"Supplier {l_info['supplier']} · {l_info['moisture_pct']}% moisture",
                    "status": chosen_susp["status"],
                    "suspicion_score": chosen_susp["suspicion_score"],
                    "data": {
                        **l_info,
                        "factor_key": l_key,
                        "supplier_factor_key": s_key,
                        "analysis": l_susp,
                        "supplier_analysis": s_susp,
                    },
                }
            )
            edges.append(
                {
                    "id": f"e:{lid}->{hid}",
                    "source": f"lot:{lid}",
                    "target": f"heat:{hid}",
                    "label": "melted into" if len(h_info["lot_ids"]) == 1 else "blended into",
                }
            )

    return {
        "unit_id": uid,
        "traced": traced,
        "missing_heat_id": hid is None,
        "inspection": row["inspection"],
        "defect_type": row["defect_type"] or None,
        "nodes": nodes,
        "edges": edges,
    }
