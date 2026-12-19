"""Counterfactual defect-rate estimation for any candidate factor.

Computes both:
  1. Model-based counterfactual: predicted overall defect rate when the
     selected factor is set to its reference level (0 for discrete indicators,
     or plant median for continuous features). When a lot is selected and has
     elevated moisture relative to normal lots, also reports the combined
     intervention resetting both the lot indicator and its moisture to median.
  2. Empirical counterfactual: observed defect rate with matching units
     excluded from the dataset.
"""

from __future__ import annotations

from typing import Any

import numpy as np

from .corrected import FittedModel
from .ingest import DataBundle


def compute_counterfactual(
    factor: str,
    bundle: DataBundle,
    fitted: FittedModel,
    corrected_result: dict[str, Any],
) -> dict[str, Any]:
    """Estimate before/after defect rate for a given factor key."""
    feature_names = fitted.feature_names
    if factor not in feature_names:
        return {
            "factor": factor,
            "found": False,
            "message": f"Factor '{factor}' was not found in the fitted model.",
        }

    idx = feature_names.index(factor)
    meta = fitted.feature_meta[idx]
    X_orig = fitted.X
    y = fitted.y
    df = fitted.traced_df

    current_probs = fitted.model.predict_proba(X_orig)[:, 1]
    current_model_rate = float(current_probs.mean())
    current_empirical_rate = float(y.mean())
    total_units = len(y)
    total_defects = int(y.sum())

    # Identify affected units
    if meta["kind"] == "discrete":
        affected_mask = X_orig[:, idx] > 0
        X_cf = X_orig.copy()
        X_cf[:, idx] = 0.0

        # If this is a lot with high moisture, also compute the joint
        # mechanism counterfactual (indicator + moisture reset to median).
        mechanism_note = None
        joint_cf_rate = None
        if meta["factor_type"] == "lot" and "moisture_pct" in feature_names:
            m_idx = feature_names.index("moisture_pct")
            med_moist_raw = float(np.nanmedian(df["moisture_pct"].to_numpy()))
            m_mean, m_std = fitted.cont_stats["moisture_pct"]
            med_moist_z = (med_moist_raw - m_mean) / m_std
            affected_moist_raw = float(np.nanmean(df.loc[affected_mask, "moisture_pct"])) if affected_mask.any() else med_moist_raw
            if abs(affected_moist_raw - med_moist_raw) >= 1.0:
                X_joint = X_cf.copy()
                X_joint[affected_mask, m_idx] = med_moist_z
                joint_cf_rate = float(fitted.model.predict_proba(X_joint)[:, 1].mean())
                mechanism_note = (
                    f"Resetting {meta['label']} also returns moisture from "
                    f"{affected_moist_raw:.2f}% to plant median {med_moist_raw:.2f}%."
                )

        # Also check parent supplier indicator reset if single-lot effect? No, keep clean:
        # just compare indicator-only vs indicator+moisture so no double counting!
        cf_probs = fitted.model.predict_proba(X_cf)[:, 1]
        model_cf_indicator_rate = float(cf_probs.mean())
        primary_cf_rate = (
            joint_cf_rate if joint_cf_rate is not None else model_cf_indicator_rate
        )
    else:
        # Continuous feature: intervene by capping high values at the median (z_median)
        raw_vals = df[factor].to_numpy(dtype=np.float64)
        med_raw = float(np.nanmedian(raw_vals))
        mean, std = fitted.cont_stats[factor]
        med_z = (med_raw - mean) / std
        affected_mask = raw_vals > med_raw
        X_cf = X_orig.copy()
        X_cf[affected_mask, idx] = med_z
        cf_probs = fitted.model.predict_proba(X_cf)[:, 1]
        model_cf_indicator_rate = float(cf_probs.mean())
        joint_cf_rate = None
        primary_cf_rate = model_cf_indicator_rate
        mechanism_note = (
            f"Capping {meta['label']} values above the median ({med_raw:.2f}) down to {med_raw:.2f}."
        )

    # Empirical rate with affected units excluded
    excluded_mask = ~affected_mask
    affected_units = int(affected_mask.sum())
    affected_defects = int(y[affected_mask].sum())
    remaining_units = int(excluded_mask.sum())
    remaining_defects = int(y[excluded_mask].sum())
    empirical_excluded_rate = (
        float(y[excluded_mask].mean()) if remaining_units > 0 else current_empirical_rate
    )

    estimated_defects_after = primary_cf_rate * total_units
    defects_prevented = max(0.0, current_model_rate * total_units - estimated_defects_after)
    reduction_pct = (
        100.0 * (current_model_rate - primary_cf_rate) / current_model_rate
        if current_model_rate > 0
        else 0.0
    )

    # Attach support info from corrected_result
    factor_info = next(
        (f for f in corrected_result["all_factors"] if f["factor"] == factor),
        None,
    )

    return {
        "factor": factor,
        "found": True,
        "label": meta["label"],
        "factor_type": meta["factor_type"],
        "kind": meta["kind"],
        "support_label": factor_info["support_label"] if factor_info else "unknown",
        "supported": factor_info["supported"] if factor_info else False,
        "total_units": total_units,
        "total_defects": total_defects,
        "affected_units": affected_units,
        "affected_defects": affected_defects,
        "remaining_units_after_exclusion": remaining_units,
        "remaining_defects_after_exclusion": remaining_defects,
        "current_overall_rate": round(current_empirical_rate, 4),
        "model_baseline_rate": round(current_model_rate, 4),
        "model_counterfactual_rate": round(primary_cf_rate, 4),
        "model_counterfactual_indicator_only_rate": round(model_cf_indicator_rate, 4),
        "model_counterfactual_with_mechanism_rate": round(joint_cf_rate, 4)
        if joint_cf_rate is not None
        else None,
        "empirical_excluded_rate": round(empirical_excluded_rate, 4),
        "estimated_defects_prevented": round(defects_prevented, 1),
        "estimated_reduction_pct": round(reduction_pct, 1),
        "mechanism_note": mechanism_note,
        "caveat": (
            "Counterfactual estimates assume other variables remain fixed and "
            "reflect observational associations in simulated data — not proven intervention outcomes."
        ),
    }
