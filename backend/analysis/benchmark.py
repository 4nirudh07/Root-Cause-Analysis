"""Multi-scenario benchmark comparing naive vs. corrected root-cause accuracy.

Runs N random scenarios (default 30) with varied true causes and confounders,
records top-1 and top-3 accuracy on discrete factor levels, logs failure cases,
and caches the JSON report to disk.
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from backend.data_gen import generate_dataset, generate_random_scenario_config

from .ingest import load_and_join_memory
from .pipeline import analyze_bundle

DEFAULT_CACHE_PATH = Path("backend/data/benchmark_cache.json")


def run_benchmark(
    n_scenarios: int = 30,
    base_seed: int = 1000,
    n_bootstrap: int = 35,
    cache_path: Path | str | None = DEFAULT_CACHE_PATH,
    force: bool = False,
) -> dict[str, Any]:
    """Run (or load cached) benchmark across N random confounded scenarios."""
    c_path = Path(cache_path) if cache_path else None
    if c_path and c_path.exists() and not force:
        cached = json.loads(c_path.read_text(encoding="utf-8"))
        if cached.get("n_scenarios") == n_scenarios:
            return cached

    t0 = time.perf_counter()
    naive_top1 = 0
    naive_top3 = 0
    corr_top1 = 0
    corr_top3 = 0

    scenarios: list[dict[str, Any]] = []
    naive_failures: list[dict[str, Any]] = []
    corrected_failures: list[dict[str, Any]] = []

    for i in range(n_scenarios):
        seed = base_seed + i
        cfg = generate_random_scenario_config(seed)
        ds = generate_dataset(cfg)
        bundle = load_and_join_memory(ds)
        res = analyze_bundle(bundle, n_bootstrap=n_bootstrap, seed=seed)

        true_key = f"{cfg.true_cause_type}={cfg.true_cause_value}"
        conf_key = f"{cfg.confounder_type}={cfg.confounder_value}"

        naive_list = [r["factor"] for r in res.naive["ranked_factors"]]
        corr_list = [r["factor"] for r in res.corrected["supported_discrete_causes"]]
        # Fallback ordering if fewer than 3 discrete factors passed CI support check
        corr_fallback = [r["factor"] for r in res.corrected["discrete_comparison"]]

        n_hit1 = bool(naive_list[:1] and naive_list[0] == true_key)
        n_hit3 = true_key in naive_list[:3]
        c_hit1 = bool(corr_list[:1] and corr_list[0] == true_key)
        c_hit3 = true_key in corr_list[:3]

        naive_top1 += int(n_hit1)
        naive_top3 += int(n_hit3)
        corr_top1 += int(c_hit1)
        corr_top3 += int(c_hit3)

        naive_rank = naive_list.index(true_key) + 1 if true_key in naive_list else None
        corr_rank = corr_list.index(true_key) + 1 if true_key in corr_list else None

        row = {
            "scenario_id": cfg.scenario_id,
            "seed": seed,
            "true_cause": true_key,
            "confounder": conf_key,
            "confounder_strength": cfg.confounder_strength,
            "naive_top1_pred": naive_list[0] if naive_list else None,
            "naive_true_rank": naive_rank,
            "naive_top1": n_hit1,
            "naive_top3": n_hit3,
            "corrected_top1_pred": corr_list[0] if corr_list else (corr_fallback[0] if corr_fallback else None),
            "corrected_true_rank": corr_rank,
            "corrected_top1": c_hit1,
            "corrected_top3": c_hit3,
            "confounder_caught": any(
                c["confounder_factor"] == conf_key
                for c in res.corrected["confounder_explanations"]
            ),
        }
        scenarios.append(row)

        if not n_hit1:
            naive_failures.append(
                {
                    "method": "naive",
                    "scenario_id": cfg.scenario_id,
                    "true_cause": true_key,
                    "predicted": row["naive_top1_pred"],
                    "confounder": conf_key,
                    "true_rank": naive_rank,
                    "reason": (
                        "Confounder ranked ahead of true cause"
                        if row["naive_top1_pred"] == conf_key
                        else "Parent/correlated factor or random noise ranked #1"
                    ),
                }
            )
        if not c_hit1:
            corrected_failures.append(
                {
                    "method": "corrected",
                    "scenario_id": cfg.scenario_id,
                    "true_cause": true_key,
                    "predicted": row["corrected_top1_pred"],
                    "confounder": conf_key,
                    "true_rank": corr_rank,
                    "reason": (
                        "No discrete factor met 95% CI support"
                        if not corr_list
                        else "Correlated factor absorbed part of the effect under L2 shrinkage"
                    ),
                }
            )

    elapsed = round(time.perf_counter() - t0, 2)
    report: dict[str, Any] = {
        "simulated_data": True,
        "n_scenarios": n_scenarios,
        "base_seed": base_seed,
        "n_bootstrap_per_scenario": n_bootstrap,
        "runtime_seconds": elapsed,
        "metrics": {
            "naive": {
                "top1_count": naive_top1,
                "top1_accuracy": round(naive_top1 / max(1, n_scenarios), 4),
                "top3_count": naive_top3,
                "top3_accuracy": round(naive_top3 / max(1, n_scenarios), 4),
            },
            "corrected": {
                "top1_count": corr_top1,
                "top1_accuracy": round(corr_top1 / max(1, n_scenarios), 4),
                "top3_count": corr_top3,
                "top3_accuracy": round(corr_top3 / max(1, n_scenarios), 4),
            },
        },
        "failure_cases": (corrected_failures + naive_failures[:8])[:12],
        "corrected_failure_count": len(corrected_failures),
        "naive_failure_count": len(naive_failures),
        "scenarios": scenarios,
    }

    if c_path:
        c_path.parent.mkdir(parents=True, exist_ok=True)
        c_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    return report
