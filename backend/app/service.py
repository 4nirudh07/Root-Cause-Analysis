"""In-memory scenario manager with caching for instant API responses."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd

from backend.analysis import (
    AnalysisResult,
    analyze_bundle,
    load_and_join_directory,
    load_and_join_frames,
    load_and_join_memory,
    run_benchmark,
)
from backend.data_gen import (
    ScenarioConfig,
    default_scenario_config,
    generate_dataset,
    generate_random_scenario_config,
    write_dataset,
)

DEFAULT_DATA_DIR = Path("backend/data")
BENCHMARK_CACHE_PATH = DEFAULT_DATA_DIR / "benchmark_cache.json"
DEFAULT_CI_CACHE_PATH = DEFAULT_DATA_DIR / "default_ci_cache.json"


class ScenarioStore:
    """Holds the active scenario's generated dataset and cached analysis."""

    def __init__(self) -> None:
        self._result: AnalysisResult | None = None
        self._active_config: dict[str, Any] = {}
        self._is_default: bool = True
        self._default_cache: AnalysisResult | None = None

    def ensure_loaded(self) -> AnalysisResult:
        if self._result is not None:
            return self._result

        # Load default scenario from backend/data if present, else generate it
        raw_csv = DEFAULT_DATA_DIR / "raw_material.csv"
        precomputed_cis = None
        if DEFAULT_CI_CACHE_PATH.exists():
            try:
                precomputed_cis = json.loads(DEFAULT_CI_CACHE_PATH.read_text(encoding="utf-8"))
            except Exception:
                precomputed_cis = None

        if raw_csv.exists():
            bundle = load_and_join_directory(DEFAULT_DATA_DIR)
            seed = (bundle.ground_truth or {}).get("seed", 42)
            self._result = analyze_bundle(
                bundle,
                n_bootstrap=80,
                seed=seed,
                precomputed_cis=precomputed_cis,
            )
            self._active_config = (
                (bundle.ground_truth or {}).get("config")
                or default_scenario_config(seed).to_dict()
            )
        else:
            cfg = default_scenario_config(seed=42)
            ds = generate_dataset(cfg)
            write_dataset(ds, DEFAULT_DATA_DIR)
            bundle = load_and_join_memory(ds)
            self._result = analyze_bundle(
                bundle,
                n_bootstrap=80,
                seed=cfg.seed,
                precomputed_cis=precomputed_cis,
            )
            self._active_config = cfg.to_dict()

        self._default_cache = self._result
        self._is_default = True
        return self._result

    def get_scenario_info(self) -> dict[str, Any]:
        res = self.ensure_loaded()
        gt = res.bundle.ground_truth or {}
        return {
            "simulated_data": True,
            "is_default": self._is_default,
            "scenario_id": gt.get("scenario_id", self._active_config.get("scenario_id")),
            "seed": gt.get("seed", self._active_config.get("seed")),
            "description": gt.get("description", self._active_config.get("description")),
            "ground_truth": {
                "true_cause": gt.get("true_cause"),
                "confounder": gt.get("confounder"),
                "decoy": gt.get("decoy"),
                "weak_real_factor": gt.get("weak_real_factor"),
            },
            "config": self._active_config,
            "coverage": res.bundle.coverage,
        }

    def regenerate(
        self,
        mode: str = "default",
        seed: int | None = None,
        confounder_strength: float | None = None,
        true_cause_log_odds: float | None = None,
    ) -> dict[str, Any]:
        if mode == "default" and (seed is None or seed == 42) and confounder_strength is None and true_cause_log_odds is None:
            if self._default_cache is not None:
                self._result = self._default_cache
                gt = self._result.bundle.ground_truth or {}
                self._active_config = gt.get("config", default_scenario_config(42).to_dict())
                self._is_default = True
                return self.get_scenario_info()

        chosen_seed = seed if seed is not None else 42
        if mode == "random":
            base_cfg = generate_random_scenario_config(chosen_seed)
            self._is_default = False
        else:
            base_cfg = default_scenario_config(chosen_seed)
            self._is_default = chosen_seed == 42 and confounder_strength is None and true_cause_log_odds is None

        # Optional parameter overrides
        cfg_dict = base_cfg.to_dict()
        if confounder_strength is not None:
            cfg_dict["confounder_strength"] = max(0.1, min(0.95, float(confounder_strength)))
        if true_cause_log_odds is not None:
            cfg_dict["true_cause_log_odds"] = max(0.4, min(4.0, float(true_cause_log_odds)))
        cfg = ScenarioConfig(**cfg_dict)

        ds = generate_dataset(cfg)
        bundle = load_and_join_memory(ds)
        self._result = analyze_bundle(bundle, n_bootstrap=60, seed=cfg.seed)
        self._active_config = cfg.to_dict()
        return self.get_scenario_info()

    def load_uploaded(
        self,
        raw_material_df: pd.DataFrame,
        furnace_df: pd.DataFrame,
        assembly_df: pd.DataFrame,
        label: str = "uploaded-csv",
    ) -> dict[str, Any]:
        bundle = load_and_join_frames(raw_material_df, furnace_df, assembly_df)
        traced = bundle.joined[bundle.joined["traced_to_lot"]]
        if len(traced) < 10:
            raise ValueError(
                f"Only {len(traced)} units could be traced from assembly_qc → furnace → raw_material "
                "(need at least 10). Check that lot_id and heat_id values match across files."
            )
        n_classes = int(traced["is_defect"].nunique())
        if n_classes < 2:
            raise ValueError(
                "Uploaded assembly_qc.csv must contain both 'pass' and 'defect' rows "
                "among traced units to run statistical analysis."
            )

        self._result = analyze_bundle(bundle, n_bootstrap=60, seed=42)
        self._is_default = False
        self._active_config = {
            "scenario_id": label,
            "seed": None,
            "description": "User-uploaded production logs.",
        }
        return self.get_scenario_info()

    def get_benchmark(self, n_scenarios: int = 30, force: bool = False) -> dict[str, Any]:
        return run_benchmark(
            n_scenarios=n_scenarios,
            base_seed=1000,
            n_bootstrap=35,
            cache_path=BENCHMARK_CACHE_PATH,
            force=force,
        )


store = ScenarioStore()
