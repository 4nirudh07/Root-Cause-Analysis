"""Evidence extraction: retrieve supporting rows across all three source logs."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .ingest import DataBundle


def _safe_float(val: Any, digits: int = 2) -> float | None:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    return round(float(val), digits)


def get_evidence_for_factor(
    factor: str,
    bundle: DataBundle,
    corrected_result: dict[str, Any],
    max_rows_per_source: int = 12,
) -> dict[str, Any]:
    """Return supporting source rows from raw_material, furnace, and assembly_qc."""
    df = bundle.joined[bundle.joined["traced_to_lot"]].copy()

    if "=" in factor:
        f_type, f_val = factor.split("=", 1)
    else:
        f_type, f_val = "continuous", factor

    if f_type == "lot":
        matching_heats = {
            hid for hid, lots in bundle.heat_lots.items() if f_val in lots
        }
        matching_lots = {f_val}
        unit_df = df[df["heat_id"].isin(matching_heats)]
    elif f_type == "supplier":
        matching_lots = {
            lid for lid, info in bundle.lot_lookup.items() if info["supplier"] == f_val
        }
        matching_heats = {
            hid for hid, sups in bundle.heat_suppliers.items() if f_val in sups
        }
        unit_df = df[df["heat_id"].isin(matching_heats)]
    elif f_type in ("furnace", "line", "shift", "operator"):
        col_map = {
            "furnace": "furnace_id",
            "line": "line",
            "shift": "shift",
            "operator": "operator",
        }
        unit_df = df[df[col_map[f_type]] == f_val]
        matching_heats = set(unit_df["heat_id"].dropna().unique().tolist())
        matching_lots = {
            lid for hid in matching_heats for lid in bundle.heat_lots.get(hid, [])
        }
    elif f_type == "continuous" and f_val in df.columns:
        q75 = float(df[f_val].quantile(0.75))
        unit_df = df[df[f_val] >= q75]
        matching_heats = set(unit_df["heat_id"].dropna().unique().tolist())
        matching_lots = {
            lid for hid in matching_heats for lid in bundle.heat_lots.get(hid, [])
        }
    else:
        return {
            "factor": factor,
            "found": False,
            "summary": None,
            "raw_material_rows": [],
            "furnace_rows": [],
            "assembly_qc_rows": [],
        }

    # Heat-level defect rates for sorting furnace evidence rows
    heat_rates = (
        unit_df.groupby("heat_id")["is_defect"].agg(["count", "sum", "mean"]).to_dict("index")
        if not unit_df.empty
        else {}
    )

    # Raw material evidence rows
    rm_rows = []
    rm_sub = bundle.raw_material[bundle.raw_material["lot_id"].isin(matching_lots)]
    rm_sub = rm_sub.sort_values("moisture_pct", ascending=False).head(max_rows_per_source)
    for _, r in rm_sub.iterrows():
        rm_rows.append(
            {
                "lot_id": r["lot_id"],
                "supplier": r["supplier"],
                "received_at": r["received_at"],
                "moisture_pct": _safe_float(r["moisture_pct"], 2),
                "carbon_pct": _safe_float(r["carbon_pct"], 3),
            }
        )

    # Furnace evidence rows (prioritize heats with highest defect rate)
    fu_sub = bundle.furnace[bundle.furnace["heat_id"].isin(matching_heats)].copy()
    fu_sub["subset_units"] = fu_sub["heat_id"].map(
        lambda h: int(heat_rates.get(h, {}).get("count", 0))
    )
    fu_sub["subset_defects"] = fu_sub["heat_id"].map(
        lambda h: int(heat_rates.get(h, {}).get("sum", 0))
    )
    fu_sub["subset_rate"] = fu_sub["heat_id"].map(
        lambda h: float(heat_rates.get(h, {}).get("mean", 0.0))
    )
    fu_sub = fu_sub.sort_values(
        ["subset_rate", "subset_defects"], ascending=[False, False]
    ).head(max_rows_per_source)

    fu_rows = []
    for _, r in fu_sub.iterrows():
        fu_rows.append(
            {
                "heat_id": r["heat_id"],
                "furnace_id": r["furnace_id"],
                "lot_ids": ";".join(r["lot_list"]),
                "start_time_raw": r["start_time"],
                "end_time_raw": r["end_time"],
                "peak_temp": _safe_float(r["peak_temp"], 1),
                "cooling_rate": _safe_float(r["cooling_rate"], 2),
                "units_in_scope": int(r["subset_units"]),
                "defects_in_scope": int(r["subset_defects"]),
                "defect_rate": round(float(r["subset_rate"]), 4),
            }
        )

    # Assembly QC evidence rows (prioritize defective units first)
    aq_sub = unit_df.sort_values(
        ["is_defect", "is_crack", "unit_id"], ascending=[False, False, True]
    ).head(max_rows_per_source)
    aq_rows = []
    for _, r in aq_sub.iterrows():
        aq_rows.append(
            {
                "unit_id": r["unit_id"],
                "line": r["line"],
                "shift": r["shift"],
                "operator": r["operator"],
                "heat_id": r["heat_id"],
                "ts_epoch": int(r["ts_epoch"]) if pd.notna(r["ts_epoch"]) else None,
                "assembled_at": r["assembled_dt"].isoformat()
                if pd.notna(r["assembled_dt"])
                else None,
                "torque": _safe_float(r["torque"], 2),
                "inspection": r["inspection"],
                "defect_type": r["defect_type"] or None,
            }
        )

    # Summary stats
    n_units = len(unit_df)
    n_defects = int(unit_df["is_defect"].sum()) if n_units else 0
    n_cracks = int(unit_df["is_crack"].sum()) if n_units else 0
    avg_moist = _safe_float(unit_df["moisture_pct"].mean(), 2) if n_units else None
    plant_med_moist = _safe_float(df["moisture_pct"].median(), 2)
    defect_rate = round(n_defects / n_units, 4) if n_units else 0.0
    crack_share = round(n_cracks / n_defects, 4) if n_defects else 0.0

    factor_meta = next(
        (f for f in corrected_result["all_factors"] if f["factor"] == factor),
        None,
    )

    return {
        "factor": factor,
        "found": True,
        "label": factor_meta["label"] if factor_meta else factor,
        "factor_stats": factor_meta,
        "summary": {
            "matching_lots": len(matching_lots),
            "matching_heats": len(matching_heats),
            "matching_units": n_units,
            "defect_count": n_defects,
            "defect_rate": defect_rate,
            "crack_count": n_cracks,
            "crack_share": crack_share,
            "avg_moisture_pct": avg_moist,
            "plant_median_moisture_pct": plant_med_moist,
        },
        "raw_material_rows": rm_rows,
        "furnace_rows": fu_rows,
        "assembly_qc_rows": aq_rows,
    }
