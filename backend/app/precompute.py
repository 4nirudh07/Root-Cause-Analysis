"""Precompute bootstrap 95% CIs for the default scenario at build time.

Saves `backend/data/default_ci_cache.json` so server cold starts (e.g., Render
free tier waking from sleep) skip the 80 bootstrap fits and bind in ~1-2s.
"""

from __future__ import annotations

import json
from pathlib import Path

from backend.analysis import analyze_bundle, load_and_join_directory

DATA_DIR = Path("backend/data")
CACHE_PATH = DATA_DIR / "default_ci_cache.json"


def main() -> None:
    bundle = load_and_join_directory(DATA_DIR)
    seed = (bundle.ground_truth or {}).get("seed", 42)
    res = analyze_bundle(bundle, n_bootstrap=80, seed=seed)
    ci_map = {
        f["factor"]: [f["ci_low"], f["ci_high"]]
        for f in res.corrected["all_factors"]
    }
    CACHE_PATH.write_text(json.dumps(ci_map, indent=2), encoding="utf-8")
    print(f"Wrote {len(ci_map)} precomputed CIs to {CACHE_PATH}")


if __name__ == "__main__":
    main()
