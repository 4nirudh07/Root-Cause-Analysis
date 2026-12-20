"""Jointly adjusted root-cause ranking with bootstrap CIs & support checks.

Fits an L2-regularized logistic regression over all discrete factors (one-hot
or fractional mass-balance shares for blended lots/suppliers) plus standardized
continuous process variables (moisture_pct, peak_temp, cooling_rate).
Estimates uncertainty via non-parametric bootstrap, runs a stratified
confounder check, and generates plain-language confounder explanations.
"""

from __future__ import annotations

import inspect
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from .ingest import DataBundle
from .naive import _format_label

_LOGREG_USES_ALPHA = "alpha" in inspect.signature(LogisticRegression.__init__).parameters


def _make_logreg(c_reg: float, max_iter: int = 1000) -> LogisticRegression:
    """Create an L2-regularized LogisticRegression compatible with sklearn 1.5–1.10+."""
    if _LOGREG_USES_ALPHA:
        return LogisticRegression(alpha=1.0 / c_reg, solver="lbfgs", max_iter=max_iter)
    return LogisticRegression(C=c_reg, solver="lbfgs", max_iter=max_iter)


def _center_categorical_coefs(
    coefs: np.ndarray,
    feature_meta: list[dict[str, Any]],
) -> np.ndarray:
    """Apply sum-to-zero centering within each discrete factor group.

    When all one-hot levels of a categorical variable are included with an
    intercept, L2 shrinkage can shift an entire block uniformly negative/positive
    (e.g., all shifts ~ -0.35), producing spurious 'protective' labels.
    Centering each group expresses every level as a contrast against its group
    average (OR = 1.0 means no deviation from typical levels of that factor).
    """
    out = coefs.copy()
    group_indices: dict[str, list[int]] = {}
    for j, meta in enumerate(feature_meta):
        if meta["kind"] == "discrete":
            group_indices.setdefault(meta["factor_type"], []).append(j)
    for idxs in group_indices.values():
        if len(idxs) > 1:
            out[..., idxs] = out[..., idxs] - np.mean(out[..., idxs], axis=-1, keepdims=True)
    return out

CONTINUOUS_FEATURES = [
    ("moisture_pct", "Moisture %"),
    ("peak_temp", "Peak temp (°C)"),
    ("cooling_rate", "Cooling rate (°C/min)"),
]


@dataclass
class FittedModel:
    """Artifacts retained from fitting the joint logistic regression model."""

    feature_names: list[str]
    feature_meta: list[dict[str, Any]]
    model: LogisticRegression
    cont_stats: dict[str, tuple[float, float]]  # col -> (mean, std)
    X: np.ndarray
    y: np.ndarray
    traced_df: pd.DataFrame
    overall_rate: float


def build_design_matrix(
    bundle: DataBundle,
) -> tuple[np.ndarray, np.ndarray, list[str], list[dict[str, Any]], dict[str, tuple[float, float]], pd.DataFrame]:
    """Construct the feature matrix X and target vector y for traced units."""
    df = bundle.joined[bundle.joined["traced_to_lot"]].copy().reset_index(drop=True)
    y = df["is_defect"].to_numpy(dtype=np.int32)
    n_rows = len(df)

    cols: list[np.ndarray] = []
    feature_names: list[str] = []
    feature_meta: list[dict[str, Any]] = []

    # 1. Fractional membership for lot and supplier (handles blended 2-lot heats cleanly)
    lot_ids = sorted(bundle.lot_lookup.keys())
    lot_col_idx = {lid: i for i, lid in enumerate(lot_ids)}
    lot_mat = np.zeros((n_rows, len(lot_ids)), dtype=np.float64)

    suppliers = sorted({v["supplier"] for v in bundle.lot_lookup.values() if v["supplier"]})
    sup_col_idx = {s: i for i, s in enumerate(suppliers)}
    sup_mat = np.zeros((n_rows, len(suppliers)), dtype=np.float64)

    for r_idx, hid in enumerate(df["heat_id"]):
        lots = bundle.heat_lots.get(hid, [])
        if lots:
            w = 1.0 / len(lots)
            for lid in lots:
                if lid in lot_col_idx:
                    lot_mat[r_idx, lot_col_idx[lid]] += w
                sup = bundle.lot_lookup.get(lid, {}).get("supplier")
                if sup in sup_col_idx:
                    sup_mat[r_idx, sup_col_idx[sup]] += w

    for i, lid in enumerate(lot_ids):
        col = lot_mat[:, i]
        n_present = int((col > 0).sum())
        d_present = int(y[col > 0].sum())
        cols.append(col)
        fname = f"lot={lid}"
        feature_names.append(fname)
        feature_meta.append(
            {
                "factor": fname,
                "factor_type": "lot",
                "factor_value": lid,
                "kind": "discrete",
                "label": _format_label("lot", lid, bundle),
                "sample_count": n_present,
                "defect_count": d_present,
                "defect_rate": round(d_present / n_present, 4) if n_present else 0.0,
                "effect_unit": "lot share (0 -> 1)",
            }
        )

    for i, sup in enumerate(suppliers):
        col = sup_mat[:, i]
        n_present = int((col > 0).sum())
        d_present = int(y[col > 0].sum())
        cols.append(col)
        fname = f"supplier={sup}"
        feature_names.append(fname)
        feature_meta.append(
            {
                "factor": fname,
                "factor_type": "supplier",
                "factor_value": sup,
                "kind": "discrete",
                "label": _format_label("supplier", sup, bundle),
                "sample_count": n_present,
                "defect_count": d_present,
                "defect_rate": round(d_present / n_present, 4) if n_present else 0.0,
                "effect_unit": "supplier share (0 -> 1)",
            }
        )

    # 2. Standard one-hot encodings for furnace, line, shift, operator
    for ftype, df_col in [
        ("furnace", "furnace_id"),
        ("line", "line"),
        ("shift", "shift"),
        ("operator", "operator"),
    ]:
        values = sorted(df[df_col].dropna().unique().tolist())
        for val in values:
            mask = (df[df_col] == val).to_numpy()
            col = mask.astype(np.float64)
            n_present = int(mask.sum())
            d_present = int(y[mask].sum())
            cols.append(col)
            fname = f"{ftype}={val}"
            feature_names.append(fname)
            feature_meta.append(
                {
                    "factor": fname,
                    "factor_type": ftype,
                    "factor_value": val,
                    "kind": "discrete",
                    "label": _format_label(ftype, val, bundle),
                    "sample_count": n_present,
                    "defect_count": d_present,
                    "defect_rate": round(d_present / n_present, 4) if n_present else 0.0,
                    "effect_unit": "level (0 -> 1)",
                }
            )

    # 3. Standardized continuous process metrics
    cont_stats: dict[str, tuple[float, float]] = {}
    for col_name, label in CONTINUOUS_FEATURES:
        raw = df[col_name].to_numpy(dtype=np.float64)
        mean = float(np.nanmean(raw))
        std = float(np.nanstd(raw))
        if not np.isfinite(std) or std < 1e-8:
            std = 1.0
        filled = np.where(np.isfinite(raw), raw, mean)
        z = (filled - mean) / std
        cont_stats[col_name] = (mean, std)
        cols.append(z)
        feature_names.append(col_name)
        feature_meta.append(
            {
                "factor": col_name,
                "factor_type": "continuous",
                "factor_value": col_name,
                "kind": "continuous",
                "label": label,
                "sample_count": n_rows,
                "defect_count": int(y.sum()),
                "defect_rate": round(float(y.mean()), 4),
                "effect_unit": f"per 1 SD ({std:.2f})",
                "mean": round(mean, 3),
                "std": round(std, 3),
            }
        )

    X = np.column_stack(cols) if cols else np.empty((n_rows, 0), dtype=np.float64)
    return X, y, feature_names, feature_meta, cont_stats, df


def fit_joint_model(bundle: DataBundle, c_reg: float = 2.0) -> FittedModel:
    """Fit the L2-regularized logistic regression model on the full traced dataset."""
    X, y, feature_names, feature_meta, cont_stats, df = build_design_matrix(bundle)
    model = _make_logreg(c_reg=c_reg, max_iter=1000)
    model.fit(X, y)
    return FittedModel(
        feature_names=feature_names,
        feature_meta=feature_meta,
        model=model,
        cont_stats=cont_stats,
        X=X,
        y=y,
        traced_df=df,
        overall_rate=float(y.mean()) if len(y) else 0.0,
    )


def _compute_stratified_table(
    bundle: DataBundle,
    df: pd.DataFrame,
    target_type: str,
    stratifier_type: str,
) -> dict[str, Any]:
    """Compute defect rates for each level of `target_type` stratified by `stratifier_type`."""
    col_map = {
        "furnace": "furnace_id",
        "line": "line",
        "shift": "shift",
        "operator": "operator",
        "supplier": "primary_supplier",
        "lot": "primary_lot",
    }
    t_col = col_map[target_type]
    s_col = col_map[stratifier_type]

    strata: list[dict[str, Any]] = []
    for s_val, s_group in df.groupby(s_col):
        if len(s_group) < 15:
            continue
        levels: list[dict[str, Any]] = []
        for t_val, t_group in s_group.groupby(t_col):
            n = len(t_group)
            d = int(t_group["is_defect"].sum())
            levels.append(
                {
                    "value": str(t_val),
                    "sample_count": n,
                    "defect_count": d,
                    "defect_rate": round(d / n, 4) if n else 0.0,
                }
            )
        levels.sort(key=lambda r: r["value"])
        strata.append(
            {
                "stratum": str(s_val),
                "total_units": len(s_group),
                "levels": levels,
            }
        )

    # Prefer showing strata that contain more than one target level (overlap)
    strata.sort(key=lambda st: (-len(st["levels"]), -st["total_units"]))
    return {
        "target_type": target_type,
        "stratifier_type": stratifier_type,
        "strata": strata,
    }


def _find_overlap_explanation(
    bundle: DataBundle,
    df: pd.DataFrame,
    conf_row: dict[str, Any],
    naive_lookup: dict[str, dict[str, Any]],
    top_causes: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Build a plain-language confounder explanation for a factor whose effect collapsed."""
    c_type = conf_row["factor_type"]
    c_val = conf_row["factor_value"]
    naive_info = naive_lookup.get(conf_row["factor"])
    if not naive_info or not top_causes:
        return None

    col_map = {
        "furnace": "furnace_id",
        "line": "line",
        "shift": "shift",
        "operator": "operator",
        "supplier": "primary_supplier",
        "lot": "primary_lot",
    }
    if c_type not in col_map:
        return None

    c_col = col_map[c_type]
    c_mask = (df[c_col] == c_val).to_numpy()
    c_units = int(c_mask.sum())
    if c_units == 0:
        return None

    # Find the supported discrete cause with strongest concentration in this factor
    best_overlap = None
    for cause in top_causes:
        if cause["kind"] != "discrete" or cause["factor_type"] == c_type:
            continue
        t_type = cause["factor_type"]
        t_val = cause["factor_value"]
        if t_type == "lot":
            matching_heats = {
                hid for hid, lots in bundle.heat_lots.items() if t_val in lots
            }
            t_mask = df["heat_id"].isin(matching_heats).to_numpy()
        elif t_type == "supplier":
            matching_heats = {
                hid for hid, sups in bundle.heat_suppliers.items() if t_val in sups
            }
            t_mask = df["heat_id"].isin(matching_heats).to_numpy()
        else:
            t_mask = (df[col_map[t_type]] == t_val).to_numpy()

        t_units = int(t_mask.sum())
        both = int((c_mask & t_mask).sum())
        if t_units == 0 or both == 0:
            continue

        share_of_cause_in_conf = both / t_units
        share_of_conf_from_cause = both / c_units

        # Also check parent supplier routing when cause is a lot (richer domain story!)
        parent_supplier_note = ""
        parent_share = 0.0
        if t_type == "lot":
            sup = bundle.lot_lookup.get(t_val, {}).get("supplier")
            if sup and c_type == "furnace":
                sup_heats = [
                    h
                    for hid, h in bundle.furnace_lookup.items()
                    if sup in h["suppliers"]
                ]
                sup_in_conf = sum(1 for h in sup_heats if h["furnace_id"] == c_val)
                if sup_heats:
                    parent_share = sup_in_conf / len(sup_heats)
                    parent_supplier_note = (
                        f"{parent_share:.0%} of Supplier {sup}'s heats "
                        f"({sup_in_conf}/{len(sup_heats)}) ran on {c_val}"
                    )

        score = max(share_of_cause_in_conf, parent_share)
        if best_overlap is None or score > best_overlap["score"]:
            best_overlap = {
                "score": score,
                "cause": cause,
                "share_of_cause_in_conf": share_of_cause_in_conf,
                "share_of_conf_from_cause": share_of_conf_from_cause,
                "parent_supplier_note": parent_supplier_note,
                "parent_share": parent_share,
            }

    if not best_overlap or best_overlap["score"] < 0.45:
        return None

    cause = best_overlap["cause"]
    ratio_vs_lowest = naive_info.get("ratio_vs_lowest", naive_info["lift"])
    c_rate_pct = naive_info["defect_rate"] * 100
    lift = naive_info["lift"]
    ci_lo = conf_row["odds_ratio_ci_low"]
    ci_hi = conf_row["odds_ratio_ci_high"]
    or_val = conf_row["odds_ratio"]

    if c_type == "supplier" and cause["factor_type"] == "lot":
        lot_sup = bundle.lot_lookup.get(cause["factor_value"], {}).get("supplier")
        if lot_sup == c_val:
            routing_phrase = (
                f"its average is pulled up by {cause['label']} "
                f"(non-defective Supplier {c_val} lots sit near baseline)"
            )
        else:
            routing_phrase = (
                f"{best_overlap['share_of_cause_in_conf']:.0%} of "
                f"{cause['label']} units went through {conf_row['label']}"
            )
    elif best_overlap["parent_supplier_note"]:
        routing_phrase = (
            f"{best_overlap['parent_supplier_note']} "
            f"(including {best_overlap['share_of_cause_in_conf']:.0%} of "
            f"{cause['label']} units)"
        )
    else:
        routing_phrase = (
            f"{best_overlap['share_of_cause_in_conf']:.0%} of "
            f"{cause['label']} units went through {conf_row['label']}"
        )

    explanation = (
        f"{conf_row['label']} looks {ratio_vs_lowest:.1f}× worse than the best "
        f"{c_type} ({c_rate_pct:.1f}% defect rate, {lift:.1f}× overall), but "
        f"{routing_phrase}. After joint adjustment, its effect is not significant "
        f"(OR {or_val:.2f}, 95% CI {ci_lo:.2f}–{ci_hi:.2f})."
    )

    return {
        "confounder_factor": conf_row["factor"],
        "confounder_label": conf_row["label"],
        "confounder_type": c_type,
        "confounder_value": c_val,
        "naive_defect_rate": naive_info["defect_rate"],
        "naive_lift": lift,
        "naive_ratio_vs_lowest": ratio_vs_lowest,
        "adjusted_odds_ratio": or_val,
        "adjusted_ci_low": ci_lo,
        "adjusted_ci_high": ci_hi,
        "explained_by_factor": cause["factor"],
        "explained_by_label": cause["label"],
        "share_of_cause_routed": round(best_overlap["share_of_cause_in_conf"], 3),
        "message": explanation,
    }


def compute_corrected_ranking(
    bundle: DataBundle,
    naive_result: dict[str, Any],
    n_bootstrap: int = 80,
    seed: int = 42,
    c_reg: float = 2.0,
    min_samples: int = 30,
    min_defects: int = 5,
    precomputed_cis: dict[str, list[float]] | None = None,
) -> dict[str, Any]:
    """Run L2 logistic regression, bootstrap CIs, support check, and explanations.

    If `precomputed_cis` maps each feature name to `[ci_low, ci_high]` (produced
    by an earlier bootstrap run on the exact same dataset/seed), the bootstrap
    loop is skipped so cold starts finish in < 2 seconds while keeping the
    exact same fitted model and intervals.
    """
    fitted = fit_joint_model(bundle, c_reg=c_reg)
    X, y = fitted.X, fitted.y
    n_rows, n_feats = X.shape

    point_coefs = _center_categorical_coefs(fitted.model.coef_[0], fitted.feature_meta)

    use_cache = (
        precomputed_cis is not None
        and all(name in precomputed_cis for name in fitted.feature_names)
    )
    if use_cache:
        ci_lows = np.array([precomputed_cis[n][0] for n in fitted.feature_names], dtype=np.float64)
        ci_highs = np.array([precomputed_cis[n][1] for n in fitted.feature_names], dtype=np.float64)
    else:
        # Non-parametric bootstrap for confidence intervals (stratified by outcome)
        rng = np.random.default_rng(seed)
        boot_coefs = np.zeros((n_bootstrap, n_feats), dtype=np.float64)
        pos_idx = np.where(y == 1)[0]
        neg_idx = np.where(y == 0)[0]

        for b in range(n_bootstrap):
            idx_pos = rng.choice(pos_idx, size=len(pos_idx), replace=True)
            idx_neg = rng.choice(neg_idx, size=len(neg_idx), replace=True)
            idx = np.concatenate([idx_pos, idx_neg])
            m = _make_logreg(c_reg=c_reg, max_iter=500)
            m.fit(X[idx], y[idx])
            boot_coefs[b] = _center_categorical_coefs(m.coef_[0], fitted.feature_meta)

        ci_lows = np.percentile(boot_coefs, 2.5, axis=0)
        ci_highs = np.percentile(boot_coefs, 97.5, axis=0)

    naive_lookup = {r["factor"]: r for r in naive_result.get("ranked_factors", [])}

    all_factors: list[dict[str, Any]] = []
    for j, meta in enumerate(fitted.feature_meta):
        coef = float(point_coefs[j])
        lo = float(ci_lows[j])
        hi = float(ci_highs[j])
        or_val = float(np.exp(np.clip(coef, -10, 10)))
        or_lo = float(np.exp(np.clip(lo, -10, 10)))
        or_hi = float(np.exp(np.clip(hi, -10, 10)))

        enough_samples = meta["sample_count"] >= min_samples
        enough_defects = meta["defect_count"] >= min_defects
        ci_above_zero = lo > 0.0
        ci_below_zero = hi < 0.0

        if not enough_samples or not enough_defects:
            support_label = "insufficient evidence"
            support_reason = (
                f"Low support ({meta['sample_count']} units, {meta['defect_count']} defects)"
            )
            supported = False
        elif ci_above_zero:
            support_label = "plausible cause"
            support_reason = "95% bootstrap CI excludes no effect (OR > 1.0)"
            supported = True
        elif ci_below_zero:
            support_label = "protective"
            support_reason = "95% bootstrap CI lies entirely below 1.0"
            supported = False
        else:
            support_label = "insufficient evidence"
            support_reason = "95% bootstrap CI overlaps no effect (OR = 1.0)"
            supported = False

        naive_info = naive_lookup.get(meta["factor"])
        entry = {
            **meta,
            "coef": round(coef, 4),
            "ci_low": round(lo, 4),
            "ci_high": round(hi, 4),
            "odds_ratio": round(or_val, 3),
            "odds_ratio_ci_low": round(or_lo, 3),
            "odds_ratio_ci_high": round(or_hi, 3),
            "supported": supported,
            "support_label": support_label,
            "support_reason": support_reason,
            "naive_rank": naive_info["rank"] if naive_info else None,
            "naive_lift": naive_info["lift"] if naive_info else None,
            "naive_defect_rate": naive_info["defect_rate"] if naive_info else meta["defect_rate"],
            "naive_ratio_vs_lowest": naive_info.get("ratio_vs_lowest") if naive_info else None,
        }
        all_factors.append(entry)

    # Supported plausible causes ranked by adjusted effect size (descending coef)
    supported_causes = [f for f in all_factors if f["supported"]]
    supported_causes.sort(key=lambda r: (-r["coef"], -r["ci_low"]))
    for idx, rec in enumerate(supported_causes, start=1):
        rec["corrected_rank"] = idx

    # Discrete-only supported ranking (useful for apples-to-apples benchmark & UI)
    supported_discrete = [f for f in supported_causes if f["kind"] == "discrete"]
    for idx, rec in enumerate(supported_discrete, start=1):
        rec["corrected_discrete_rank"] = idx

    # Not-supported / ruled-out factors sorted by naive lift so confounders stand out
    insufficient = [f for f in all_factors if not f["supported"]]
    insufficient.sort(
        key=lambda r: (
            -(r["naive_lift"] or 0.0),
            -r["coef"],
        )
    )

    # Detect & explain misleading naive suspects (confounders + decoys)
    confounder_explanations: list[dict[str, Any]] = []
    seen_conf: set[str] = set()
    for f in insufficient:
        if f["kind"] != "discrete":
            continue
        naive_ratio = f.get("naive_ratio_vs_lowest") or 0.0
        naive_lift = f.get("naive_lift") or 0.0
        if naive_lift >= 1.35 or naive_ratio >= 1.75:
            exp = _find_overlap_explanation(
                bundle, fitted.traced_df, f, naive_lookup, supported_discrete
            )
            if exp and f["factor"] not in seen_conf:
                confounder_explanations.append(exp)
                seen_conf.add(f["factor"])

    # Compute key stratified checks for visual evidence
    stratified_checks: list[dict[str, Any]] = [
        _compute_stratified_table(bundle, fitted.traced_df, "furnace", "supplier"),
    ]
    # Also stratify the top confounder by the top supported discrete cause if different
    if confounder_explanations:
        top_c = confounder_explanations[0]
        if top_c["explained_by_factor"].startswith("lot="):
            lot_val = top_c["explained_by_factor"].split("=", 1)[1]
            df_strat = fitted.traced_df.copy()
            matching_heats = {
                hid for hid, lots in bundle.heat_lots.items() if lot_val in lots
            }
            df_strat["lot_bucket"] = np.where(
                df_strat["heat_id"].isin(matching_heats),
                lot_val,
                "All other lots",
            )
            col_map = {
                "furnace": "furnace_id",
                "line": "line",
                "shift": "shift",
                "operator": "operator",
            }
            t_col = col_map.get(top_c["confounder_type"], "furnace_id")
            strata = []
            for s_val, sg in df_strat.groupby("lot_bucket"):
                levels = []
                for t_val, tg in sg.groupby(t_col):
                    levels.append(
                        {
                            "value": str(t_val),
                            "sample_count": len(tg),
                            "defect_count": int(tg["is_defect"].sum()),
                            "defect_rate": round(float(tg["is_defect"].mean()), 4),
                        }
                    )
                levels.sort(key=lambda r: r["value"])
                strata.append(
                    {
                        "stratum": str(s_val),
                        "total_units": len(sg),
                        "levels": levels,
                    }
                )
            strata.sort(key=lambda st: (0 if st["stratum"] == lot_val else 1))
            stratified_checks.append(
                {
                    "target_type": top_c["confounder_type"],
                    "stratifier_type": f"lot ({lot_val} vs others)",
                    "strata": strata,
                }
            )

    # Also build a compact suspicion lookup for lineage graph coloring
    suspicion_map: dict[str, dict[str, Any]] = {}
    max_coef = max((f["coef"] for f in supported_causes), default=1.0) or 1.0
    for f in all_factors:
        if f["kind"] != "discrete":
            continue
        if f["supported"]:
            norm = min(1.0, max(0.35, f["coef"] / max_coef))
            status = "plausible_cause" if f["corrected_discrete_rank"] <= 2 else "weak_cause"
        elif any(c["confounder_factor"] == f["factor"] for c in confounder_explanations):
            norm = 0.2
            status = "confounded"
        else:
            norm = 0.0
            status = "normal"
        suspicion_map[f["factor"]] = {
            "suspicion_score": round(norm, 3),
            "status": status,
            "odds_ratio": f["odds_ratio"],
            "odds_ratio_ci_low": f["odds_ratio_ci_low"],
            "odds_ratio_ci_high": f["odds_ratio_ci_high"],
            "support_label": f["support_label"],
            "naive_defect_rate": f["naive_defect_rate"],
            "naive_lift": f["naive_lift"],
            "label_note": f["support_reason"],
        }

    # Build a ranked view of all discrete factors sorted by corrected effect size
    # (for the side-by-side animated naive vs corrected UI comparison)
    discrete_all = [f for f in all_factors if f["kind"] == "discrete"]
    discrete_all.sort(key=lambda r: (0 if r["supported"] else 1, -r["coef"]))
    for idx, f in enumerate(discrete_all, start=1):
        f["corrected_overall_discrete_pos"] = idx

    return {
        "model_info": {
            "method": "L2-regularized logistic regression (joint)",
            "regularization_C": c_reg,
            "n_observations": n_rows,
            "n_features": n_feats,
            "n_bootstrap": n_bootstrap,
            "min_samples": min_samples,
            "min_defects": min_defects,
            "note": (
                "Rankings represent plausible causes with statistical evidence, "
                "never definitive causal proof."
            ),
        },
        "supported_causes": supported_causes,
        "supported_discrete_causes": supported_discrete,
        "insufficient_evidence": insufficient,
        "all_factors": all_factors,
        "discrete_comparison": discrete_all,
        "confounder_explanations": confounder_explanations,
        "stratified_checks": stratified_checks,
        "suspicion_map": suspicion_map,
        "_fitted": fitted,  # stripped before JSON serialization by API
    }
