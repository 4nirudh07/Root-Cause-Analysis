"""End-to-end analysis pipeline combining ingest, naive, and corrected rankings."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import pandas as pd

from .corrected import FittedModel, compute_corrected_ranking
from .counterfactual import compute_counterfactual
from .evidence import get_evidence_for_factor
from .ingest import DataBundle, build_unit_lineage
from .naive import compute_naive_ranking


@dataclass
class AnalysisResult:
    """Cached analysis artifacts for a single scenario."""

    bundle: DataBundle
    overview: dict[str, Any]
    naive: dict[str, Any]
    corrected: dict[str, Any]
    fitted: FittedModel

    def public_corrected(self) -> dict[str, Any]:
        return {k: v for k, v in self.corrected.items() if k != "_fitted"}

    def lineage_for_unit(self, unit_id: str) -> dict[str, Any] | None:
        return build_unit_lineage(
            unit_id, self.bundle, suspicion_map=self.corrected["suspicion_map"]
        )

    def counterfactual_for(self, factor: str) -> dict[str, Any]:
        return compute_counterfactual(
            factor, self.bundle, self.fitted, self.corrected
        )

    def evidence_for(self, factor: str, max_rows: int = 12) -> dict[str, Any]:
        return get_evidence_for_factor(
            factor, self.bundle, self.corrected, max_rows_per_source=max_rows
        )


def _build_overview(
    bundle: DataBundle,
    naive: dict[str, Any],
    corrected: dict[str, Any],
) -> dict[str, Any]:
    df = bundle.joined.copy()
    traced = df[df["traced_to_lot"]]

    # Daily defect trend based on normalized UTC assembly timestamps
    trend_rows: list[dict[str, Any]] = []
    if df["assembled_dt"].notna().any():
        df["day"] = df["assembled_dt"].dt.strftime("%Y-%m-%d")
        daily = (
            df.dropna(subset=["day"])
            .groupby("day")
            .agg(
                units=("unit_id", "count"),
                defects=("is_defect", "sum"),
                cracks=("is_crack", "sum"),
            )
            .reset_index()
            .sort_values("day")
        )
        for _, r in daily.iterrows():
            u = int(r["units"])
            d = int(r["defects"])
            trend_rows.append(
                {
                    "date": str(r["day"]),
                    "units": u,
                    "defects": d,
                    "cracks": int(r["cracks"]),
                    "defect_rate": round(d / u, 4) if u else 0.0,
                }
            )

    # Defect type breakdown
    defects_only = df[df["is_defect"] == 1]
    type_counts = (
        defects_only["defect_type"].value_counts().to_dict()
        if not defects_only.empty
        else {}
    )
    defect_breakdown = [
        {"type": k or "unknown", "count": int(v)}
        for k, v in type_counts.items()
    ]

    # Sample defective units for quick selection in Lineage Explorer
    defective_traced = traced[traced["is_defect"] == 1].sort_values(
        ["is_crack", "unit_id"], ascending=[False, True]
    )
    top_cause_factor = (
        corrected["supported_discrete_causes"][0]["factor"]
        if corrected["supported_discrete_causes"]
        else None
    )
    sample_units: list[dict[str, Any]] = []
    # Prioritize a mix of top-cause defective units and other defective units
    if top_cause_factor and top_cause_factor.startswith("lot="):
        lot_id = top_cause_factor.split("=", 1)[1]
        matching_heats = {
            hid for hid, lots in bundle.heat_lots.items() if lot_id in lots
        }
        primary_df = defective_traced[defective_traced["heat_id"].isin(matching_heats)].head(10)
        other_df = defective_traced[~defective_traced["heat_id"].isin(matching_heats)].head(6)
        sample_df = pd.concat([primary_df, other_df], ignore_index=True)
    else:
        sample_df = defective_traced.head(16)

    for _, r in sample_df.iterrows():
        sample_units.append(
            {
                "unit_id": r["unit_id"],
                "heat_id": r["heat_id"],
                "furnace_id": r["furnace_id"],
                "primary_lot": r["primary_lot"],
                "primary_supplier": r["primary_supplier"],
                "line": r["line"],
                "shift": r["shift"],
                "defect_type": r["defect_type"] or "defect",
            }
        )

    # Include a couple of untraced defective units to demonstrate missing heat_id handling
    untraced_def = df[(~df["traced_to_heat"]) & (df["is_defect"] == 1)].head(3)
    for _, r in untraced_def.iterrows():
        sample_units.append(
            {
                "unit_id": r["unit_id"],
                "heat_id": None,
                "furnace_id": None,
                "primary_lot": None,
                "primary_supplier": None,
                "line": r["line"],
                "shift": r["shift"],
                "defect_type": r["defect_type"] or "defect",
            }
        )

    total_defects = int(df["is_defect"].sum())
    total_units = len(df)

    return {
        "simulated_data": True,
        "coverage": bundle.coverage,
        "kpis": {
            "total_units": total_units,
            "total_lots": bundle.coverage["total_lots"],
            "total_heats": bundle.coverage["total_heats"],
            "total_defects": total_defects,
            "overall_defect_rate": round(total_defects / max(1, total_units), 4),
            "pct_units_traced": bundle.coverage["pct_units_traced"],
            "crack_defects": int(df["is_crack"].sum()),
            "top_naive_suspect": naive["ranked_factors"][0]["label"]
            if naive["ranked_factors"]
            else None,
            "top_corrected_cause": corrected["supported_discrete_causes"][0]["label"]
            if corrected["supported_discrete_causes"]
            else None,
            "confounders_flagged": len(corrected["confounder_explanations"]),
        },
        "defect_trend": trend_rows,
        "defect_breakdown": defect_breakdown,
        "sample_defective_units": sample_units,
        "confounder_preview": corrected["confounder_explanations"][:1],
    }


def analyze_bundle(
    bundle: DataBundle,
    n_bootstrap: int = 80,
    seed: int = 42,
    c_reg: float = 2.0,
    precomputed_cis: dict[str, list[float]] | None = None,
) -> AnalysisResult:
    """Run the full RootTrace analysis pipeline on a normalized DataBundle."""
    naive = compute_naive_ranking(bundle)
    corrected = compute_corrected_ranking(
        bundle,
        naive_result=naive,
        n_bootstrap=n_bootstrap,
        seed=seed,
        c_reg=c_reg,
        precomputed_cis=precomputed_cis,
    )
    fitted = corrected["_fitted"]
    overview = _build_overview(bundle, naive, corrected)
    return AnalysisResult(
        bundle=bundle,
        overview=overview,
        naive=naive,
        corrected=corrected,
        fitted=fitted,
    )
