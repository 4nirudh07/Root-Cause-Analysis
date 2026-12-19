"""Naive univariate root-cause ranking (defect rate & lift per factor level).

Deliberately performs NO adjustment for confounders or sample-size support
beyond computing raw statistics, so RootTrace can contrast misleading naive
rankings against the jointly adjusted corrected ranking.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .ingest import DataBundle

DISCRETE_FACTORS = ("supplier", "lot", "furnace", "line", "shift", "operator")


def _compute_membership_mask(
    joined: pd.DataFrame,
    factor_type: str,
    factor_value: str,
    heat_lots: dict[str, list[str]],
    heat_suppliers: dict[str, list[str]],
) -> np.ndarray:
    """Boolean mask of units belonging to `factor_type=factor_value`."""
    if factor_type == "lot":
        matching_heats = {
            hid for hid, lots in heat_lots.items() if factor_value in lots
        }
        return joined["heat_id"].isin(matching_heats).to_numpy()
    if factor_type == "supplier":
        matching_heats = {
            hid for hid, sups in heat_suppliers.items() if factor_value in sups
        }
        return joined["heat_id"].isin(matching_heats).to_numpy()
    col_map = {
        "furnace": "furnace_id",
        "line": "line",
        "shift": "shift",
        "operator": "operator",
    }
    col = col_map[factor_type]
    return (joined[col] == factor_value).to_numpy()


def compute_naive_ranking(
    bundle: DataBundle,
    min_samples_for_rank: int = 20,
) -> dict[str, Any]:
    """Compute naive defect rates, lifts, and rankings across all factor levels."""
    df = bundle.joined[bundle.joined["traced_to_lot"]].copy()
    if df.empty:
        return {
            "overall_defect_rate": 0.0,
            "overall_units": 0,
            "overall_defects": 0,
            "ranked_factors": [],
            "by_factor_type": {},
            "continuous_bins": [],
        }

    y = df["is_defect"].to_numpy()
    cracks = df["is_crack"].to_numpy()
    overall_units = len(df)
    overall_defects = int(y.sum())
    overall_rate = overall_defects / overall_units if overall_units else 0.0

    # Collect all factor values
    levels_by_type: dict[str, list[str]] = {
        "supplier": sorted(df["primary_supplier"].dropna().unique().tolist())
        if bundle.raw_material.empty
        else sorted(bundle.raw_material["supplier"].dropna().unique().tolist()),
        "lot": sorted(bundle.lot_lookup.keys()),
        "furnace": sorted(df["furnace_id"].dropna().unique().tolist()),
        "line": sorted(df["line"].dropna().unique().tolist()),
        "shift": sorted(df["shift"].dropna().unique().tolist()),
        "operator": sorted(df["operator"].dropna().unique().tolist()),
    }

    records: list[dict[str, Any]] = []
    by_factor_type: dict[str, list[dict[str, Any]]] = {}

    for ftype in DISCRETE_FACTORS:
        group_rows: list[dict[str, Any]] = []
        for fval in levels_by_type[ftype]:
            mask = _compute_membership_mask(
                df, ftype, fval, bundle.heat_lots, bundle.heat_suppliers
            )
            n = int(mask.sum())
            if n == 0:
                continue
            d = int(y[mask].sum())
            c = int(cracks[mask].sum())
            rate = d / n
            rest_n = overall_units - n
            rest_d = overall_defects - d
            rest_rate = rest_d / rest_n if rest_n > 0 else overall_rate
            lift = rate / overall_rate if overall_rate > 0 else 0.0
            relative_risk = rate / rest_rate if rest_rate > 0 else (lift if d > 0 else 0.0)
            crack_share = c / d if d > 0 else 0.0

            rec = {
                "factor": f"{ftype}={fval}",
                "factor_type": ftype,
                "factor_value": fval,
                "label": _format_label(ftype, fval, bundle),
                "sample_count": n,
                "defect_count": d,
                "crack_count": c,
                "crack_share": round(crack_share, 4),
                "defect_rate": round(rate, 4),
                "rest_defect_rate": round(rest_rate, 4),
                "lift": round(lift, 3),
                "relative_risk": round(relative_risk, 3),
            }
            group_rows.append(rec)
            if n >= min_samples_for_rank:
                records.append(rec)

        # Compute ratio vs lowest-rate level within the same factor type
        if group_rows:
            min_rate = min(r["defect_rate"] for r in group_rows if r["defect_rate"] > 0) if any(
                r["defect_rate"] > 0 for r in group_rows
            ) else 0.0
            group_rows.sort(key=lambda r: (-r["defect_rate"], -r["defect_count"]))
            for idx, r in enumerate(group_rows, start=1):
                r["rank_within_type"] = idx
                r["ratio_vs_lowest"] = (
                    round(r["defect_rate"] / min_rate, 2) if min_rate > 0 else 0.0
                )
        by_factor_type[ftype] = group_rows

    records.sort(key=lambda r: (-r["defect_rate"], -r["relative_risk"], -r["defect_count"]))
    for rank, rec in enumerate(records, start=1):
        rec["rank"] = rank

    # Also compute simple high-vs-low quartile splits for continuous metrics
    continuous_bins: list[dict[str, Any]] = []
    for col, label in [
        ("moisture_pct", "Moisture %"),
        ("cooling_rate", "Cooling rate (°C/min)"),
        ("peak_temp", "Peak temp (°C)"),
        ("torque", "Torque (Nm)"),
    ]:
        if col not in df.columns:
            continue
        vals = df[col]
        q75 = float(vals.quantile(0.75))
        high_mask = (vals >= q75).to_numpy()
        low_mask = ~high_mask
        if high_mask.sum() == 0 or low_mask.sum() == 0:
            continue
        high_rate = float(y[high_mask].mean())
        low_rate = float(y[low_mask].mean())
        continuous_bins.append(
            {
                "metric": col,
                "label": label,
                "threshold_q75": round(q75, 2),
                "high_count": int(high_mask.sum()),
                "high_defect_rate": round(high_rate, 4),
                "low_count": int(low_mask.sum()),
                "low_defect_rate": round(low_rate, 4),
                "lift_high_vs_overall": round(
                    high_rate / overall_rate if overall_rate > 0 else 0.0, 3
                ),
            }
        )

    return {
        "overall_defect_rate": round(overall_rate, 4),
        "overall_units": overall_units,
        "overall_defects": overall_defects,
        "ranked_factors": records,
        "by_factor_type": by_factor_type,
        "continuous_bins": continuous_bins,
    }


def _format_label(ftype: str, fval: str, bundle: DataBundle) -> str:
    if ftype == "lot":
        info = bundle.lot_lookup.get(fval)
        if info:
            return f"Lot {fval} (Supplier {info['supplier']})"
        return f"Lot {fval}"
    if ftype == "supplier":
        return f"Supplier {fval}"
    if ftype == "furnace":
        return f"Furnace {fval}"
    if ftype == "line":
        return f"Line {fval}"
    if ftype == "shift":
        return f"{fval.capitalize()} shift"
    if ftype == "operator":
        return f"Operator {fval}"
    return f"{ftype}={fval}"
