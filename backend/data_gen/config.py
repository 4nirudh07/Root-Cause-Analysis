"""Scenario configuration for synthetic manufacturing data generation.

Defines the ScenarioConfig dataclass, the flagship default scenario (with a
planted Supplier B lot moisture defect confounded by Furnace F3), and a helper
to sample random scenarios with varied true causes and confounders for
benchmarking.
"""

from __future__ import annotations

import random
from dataclasses import asdict, dataclass
from typing import Any, Literal

FactorType = Literal["lot", "supplier", "furnace", "line", "shift", "operator"]

SUPPLIERS = ("A", "B", "C")
FURNACES = ("F1", "F2", "F3")
LINES = ("L1", "L2", "L3")
SHIFTS = ("day", "evening", "night")
OPERATORS = ("OP-01", "OP-02", "OP-03", "OP-04", "OP-05", "OP-06")
DEFECT_TYPES = ("crack", "warp", "surface_pit", "tolerance")


@dataclass(frozen=True)
class ScenarioConfig:
    """Parameters governing a synthetic multi-stage production scenario."""

    scenario_id: str
    seed: int
    description: str

    # Dataset sizing & missingness
    n_lots: int = 20
    n_heats: int = 60
    n_units: int = 5000
    missing_heat_rate: float = 0.03
    baseline_defect_rate: float = 0.035

    # Planted TRUE CAUSE
    true_cause_type: FactorType = "lot"
    true_cause_value: str = "LOT-2026-0141"
    true_cause_supplier: str = "B"
    # Additive log-odds lift applied on top of baseline when the true cause is present.
    # For a baseline ~3.5% (log-odds -3.32), +2.9 yields ~40% defect probability.
    true_cause_log_odds: float = 2.9
    # When true_cause_type is "lot", high moisture is the physical mechanism tied
    # to that lot (moisture_pct ~ high_moisture_mean vs baseline ~1.6%).
    moisture_effect_log_odds: float = 0.55
    defect_type_primary: str = "crack"

    # Planted CONFOUNDER (correlated with the true cause's material/routing,
    # zero direct causal effect of its own).
    confounder_type: FactorType = "furnace"
    confounder_value: str = "F3"
    confounder_strength: float = 0.80  # ~80% routing affinity

    # Planted DECOY (zero true causal effect; allowed to pick up mild
    # random/coincidental bump in naive stats so support checks flag it).
    decoy_type: FactorType = "shift"
    decoy_value: str = "night"
    decoy_bump_rate: float = 0.0  # Keep 0 so ground truth truly has no effect

    # Weak secondary real factor (small continuous effect)
    weak_factor_name: str = "cooling_rate"
    weak_factor_center: float = 14.0
    weak_factor_log_odds: float = 0.14  # per C/min above center

    # Realism tweaks: introduce deliberate minor formatting inconsistencies
    # so the analysis engine's normalization step is genuinely exercised.
    inject_format_quirks: bool = True

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def default_scenario_config(seed: int = 42) -> ScenarioConfig:
    """Return the flagship hackathon demo scenario.

    - TRUE CAUSE: Supplier B lot LOT-2026-0141 (elevated moisture) sharply
      raises crack-defect probability.
    - CONFOUNDER: ~80% of Supplier B material is routed through Furnace F3,
      making F3 look ~3x worse in naive rankings.
    - DECOY: Night shift may show a small apparent bump with no true causal
      effect, so the corrected model should flag it as insufficient evidence.
    - WEAK REAL FACTOR: High cooling_rate adds a small defect increase.
    """
    return ScenarioConfig(
        scenario_id="default-ind06",
        seed=seed,
        description=(
            "Supplier B lot LOT-2026-0141 (high moisture) drives crack defects, "
            "confounded by ~80% routing of Supplier B through Furnace F3. "
            "Night shift is a non-causal decoy; high cooling_rate adds a weak real effect."
        ),
        n_lots=20,
        n_heats=60,
        n_units=5000,
        missing_heat_rate=0.03,
        baseline_defect_rate=0.032,
        true_cause_type="lot",
        true_cause_value="LOT-2026-0141",
        true_cause_supplier="B",
        true_cause_log_odds=1.55,
        moisture_effect_log_odds=0.40,
        defect_type_primary="crack",
        confounder_type="furnace",
        confounder_value="F3",
        confounder_strength=0.80,
        decoy_type="shift",
        decoy_value="night",
        decoy_bump_rate=0.0,
        weak_factor_name="cooling_rate",
        weak_factor_center=14.0,
        weak_factor_log_odds=0.14,
        inject_format_quirks=True,
    )


def generate_random_scenario_config(seed: int) -> ScenarioConfig:
    """Generate a randomized scenario with a distinct true cause and confounder.

    Designed for benchmarking naive vs. corrected root-cause ranking across
    diverse confounding structures (material->furnace, supplier->line,
    furnace->operator, etc.).
    """
    rng = random.Random(seed)

    # Choose true cause from meaningful upstream/process factor types.
    cause_type: FactorType = rng.choices(
        population=["lot", "supplier", "furnace", "line"],
        weights=[0.35, 0.30, 0.20, 0.15],
        k=1,
    )[0]

    # Pick a supplier for lot/supplier causes
    supplier = rng.choice(SUPPLIERS)
    lot_num = rng.randint(130, 149)
    lot_id = f"LOT-2026-{lot_num:04d}"

    if cause_type == "lot":
        cause_value = lot_id
        confounder_choices: list[tuple[FactorType, str]] = [
            ("furnace", rng.choice(FURNACES)),
            ("line", rng.choice(LINES)),
        ]
    elif cause_type == "supplier":
        cause_value = supplier
        confounder_choices = [
            ("furnace", rng.choice(FURNACES)),
            ("line", rng.choice(LINES)),
        ]
    elif cause_type == "furnace":
        cause_value = rng.choice(FURNACES)
        confounder_choices = [
            ("line", rng.choice(LINES)),
            ("operator", rng.choice(OPERATORS)),
        ]
    else:  # line
        cause_value = rng.choice(LINES)
        confounder_choices = [
            ("shift", rng.choice(SHIFTS)),
            ("operator", rng.choice(OPERATORS)),
        ]

    confounder_type, confounder_value = rng.choice(confounder_choices)

    # Choose a decoy factor type distinct from both cause and confounder
    all_decoy_options: list[tuple[FactorType, str]] = [
        ("shift", rng.choice(SHIFTS)),
        ("operator", rng.choice(OPERATORS)),
        ("line", rng.choice(LINES)),
    ]
    valid_decoys = [
        (t, v)
        for t, v in all_decoy_options
        if t != cause_type and t != confounder_type
    ]
    decoy_type, decoy_value = rng.choice(valid_decoys)

    defect_type_primary = rng.choice(("crack", "warp", "surface_pit"))
    confounder_strength = round(rng.uniform(0.68, 0.85), 2)
    baseline_rate = round(rng.uniform(0.025, 0.045), 3)
    weak_effect = round(rng.uniform(0.08, 0.16), 3)

    if cause_type == "lot":
        cause_log_odds = round(rng.uniform(1.3, 1.9), 2)
        moisture_log_odds = round(rng.uniform(0.32, 0.48), 2)
    else:
        cause_log_odds = round(rng.uniform(1.6, 2.4), 2)
        moisture_log_odds = 0.0

    return ScenarioConfig(
        scenario_id=f"bench-{seed:04d}",
        seed=seed,
        description=(
            f"Random scenario (seed={seed}): {cause_type}={cause_value} causes "
            f"{defect_type_primary} defects, confounded by {confounder_type}={confounder_value} "
            f"({int(confounder_strength * 100)}% routing affinity); "
            f"decoy {decoy_type}={decoy_value}."
        ),
        n_lots=20,
        n_heats=60,
        n_units=5000,
        missing_heat_rate=0.03,
        baseline_defect_rate=baseline_rate,
        true_cause_type=cause_type,
        true_cause_value=cause_value,
        true_cause_supplier=supplier,
        true_cause_log_odds=cause_log_odds,
        moisture_effect_log_odds=moisture_log_odds,
        defect_type_primary=defect_type_primary,
        confounder_type=confounder_type,
        confounder_value=confounder_value,
        confounder_strength=confounder_strength,
        decoy_type=decoy_type,
        decoy_value=decoy_value,
        decoy_bump_rate=0.0,
        weak_factor_name="cooling_rate",
        weak_factor_center=14.0,
        weak_factor_log_odds=weak_effect,
        inject_format_quirks=True,
    )
