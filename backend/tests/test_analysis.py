"""Core statistical & data-engineering tests for the RootTrace analysis engine.

Verifies:
  1. Cross-system join normalization yields expected coverage (~96–98% traced).
  2. Default scenario: corrected ranking recovers planted cause LOT-2026-0141
     at rank #1 (discrete factors).
  3. Default scenario: decoy night shift is flagged "insufficient evidence".
  4. Default scenario: confounder Furnace F3 is NOT ranked as a plausible cause
     and receives a plain-language confounder explanation.
  5. Counterfactual & evidence endpoints produce sensible, grounded outputs.
"""

from __future__ import annotations

from backend.analysis import analyze_bundle, load_and_join_memory
from backend.data_gen import default_scenario_config, generate_dataset


def _run_default():
    cfg = default_scenario_config(seed=42)
    ds = generate_dataset(cfg)
    bundle = load_and_join_memory(ds)
    res = analyze_bundle(bundle, n_bootstrap=60, seed=42)
    return cfg, ds, bundle, res


def test_join_coverage_and_normalization():
    cfg, _, bundle, _ = _run_default()
    cov = bundle.coverage
    assert cov["total_units"] == cfg.n_units
    assert cov["total_heats"] == cfg.n_heats
    assert cov["total_lots"] == cfg.n_lots
    # ~3% missing heat_id -> traced coverage should be roughly 94%–99%
    assert 94.0 <= cov["pct_units_traced"] <= 99.0
    assert cov["unmatched_heat_id_count"] == 0
    assert cov["chronology_valid_pct"] == 100.0
    # Deliberate format quirks should have been normalized
    assert cov["format_normalizations"]["furnace_lot_ids"] > 0
    assert cov["format_normalizations"]["assembly_heat_ids"] > 0


def test_corrected_recovers_planted_cause_top1():
    cfg, _, _, res = _run_default()
    expected = f"{cfg.true_cause_type}={cfg.true_cause_value}"
    discrete_supported = res.corrected["supported_discrete_causes"]
    assert len(discrete_supported) >= 1
    assert discrete_supported[0]["factor"] == expected
    assert discrete_supported[0]["supported"] is True
    assert discrete_supported[0]["support_label"] == "plausible cause"
    assert discrete_supported[0]["odds_ratio_ci_low"] > 1.0


def test_decoy_flagged_insufficient_evidence():
    cfg, _, _, res = _run_default()
    decoy_key = f"{cfg.decoy_type}={cfg.decoy_value}"
    all_map = {f["factor"]: f for f in res.corrected["all_factors"]}
    assert decoy_key in all_map
    decoy = all_map[decoy_key]
    assert decoy["supported"] is False
    assert decoy["support_label"] == "insufficient evidence"
    assert decoy_key not in [f["factor"] for f in res.corrected["supported_causes"]]


def test_confounder_explained_and_not_top_cause():
    cfg, _, _, res = _run_default()
    conf_key = f"{cfg.confounder_type}={cfg.confounder_value}"
    all_map = {f["factor"]: f for f in res.corrected["all_factors"]}
    conf = all_map[conf_key]
    assert conf["supported"] is False
    assert conf["support_label"] == "insufficient evidence"

    explanations = res.corrected["confounder_explanations"]
    assert any(e["confounder_factor"] == conf_key for e in explanations)
    f3_exp = next(e for e in explanations if e["confounder_factor"] == conf_key)
    assert "LOT-2026-0141" in f3_exp["explained_by_factor"]
    assert "not significant" in f3_exp["message"].lower()


def test_counterfactual_and_evidence_grounded():
    _, _, _, res = _run_default()
    cf = res.counterfactual_for("lot=LOT-2026-0141")
    assert cf["found"] is True
    assert cf["model_counterfactual_rate"] < cf["current_overall_rate"]
    assert cf["empirical_excluded_rate"] < cf["current_overall_rate"]
    assert cf["estimated_defects_prevented"] > 50

    ev = res.evidence_for("lot=LOT-2026-0141")
    assert ev["found"] is True
    assert len(ev["raw_material_rows"]) >= 1
    assert len(ev["furnace_rows"]) >= 1
    assert len(ev["assembly_qc_rows"]) >= 1
    assert ev["raw_material_rows"][0]["lot_id"] == "LOT-2026-0141"
    assert ev["raw_material_rows"][0]["moisture_pct"] > 4.5


def test_lineage_graph_for_traced_and_untraced_units():
    _, _, bundle, res = _run_default()
    sample = res.overview["sample_defective_units"][0]
    g = res.lineage_for_unit(sample["unit_id"])
    assert g is not None
    assert g["traced"] is True
    stages = {n["stage"] for n in g["nodes"]}
    assert stages == {"lot", "heat", "unit"}
    assert len(g["edges"]) >= 2

    # Missing heat_id unit returns an untraced single-node graph gracefully
    missing_rows = bundle.joined[~bundle.joined["traced_to_heat"]]
    assert not missing_rows.empty
    miss_uid = missing_rows.iloc[0]["unit_id"]
    gm = res.lineage_for_unit(miss_uid)
    assert gm is not None
    assert gm["traced"] is False
    assert gm["missing_heat_id"] is True
    assert len(gm["nodes"]) == 1
