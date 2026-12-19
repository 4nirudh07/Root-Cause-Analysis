"""Deterministic synthetic dataset generator for RootTrace (IND06).

Produces three CSV logs with deliberately inconsistent timestamp and ID
formats so the downstream analysis engine must normalize and join them:
  1. raw_material.csv  (ISO 8601 timestamps)
  2. furnace.csv       (DD/MM/YYYY HH:mm timestamps, semicolon-separated lot_ids)
  3. assembly_qc.csv   (Unix epoch timestamps, ~3% missing heat_id)

Also records the exact planted causal structure in ground_truth.json.
Uses Python's stdlib random module seeded from ScenarioConfig.seed so output
is 100% reproducible across platforms with zero extra dependencies.
"""

from __future__ import annotations

import csv
import json
import math 
import random
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .config import (
    DEFECT_TYPES,
    FURNACES,
    LINES,
    OPERATORS,
    SHIFTS,
    SUPPLIERS,
    ScenarioConfig,
)

RAW_MATERIAL_COLUMNS = [
    "lot_id",
    "supplier",
    "received_at",
    "moisture_pct",
    "carbon_pct",
]

FURNACE_COLUMNS = [
    "heat_id",
    "furnace_id",
    "lot_ids",
    "start_time",
    "end_time",
    "peak_temp",
    "cooling_rate",
]

ASSEMBLY_QC_COLUMNS = [
    "unit_id",
    "line",
    "shift",
    "operator",
    "heat_id",
    "ts",
    "torque",
    "inspection",
    "defect_type",
]


@dataclass
class GeneratedDataset:
    """In-memory representation of a generated scenario and its ground truth."""

    config: ScenarioConfig
    raw_materials: list[dict[str, Any]]
    furnaces: list[dict[str, Any]]
    assembly_qc: list[dict[str, Any]]
    ground_truth: dict[str, Any]


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _logit(p: float) -> float:
    p = _clamp(p, 1e-6, 1.0 - 1e-6)
    return math.log(p / (1.0 - p))


def _sigmoid(x: float) -> float:
    if x >= 0:
        z = math.exp(-x)
        return 1.0 / (1.0 + z)
    z = math.exp(x)
    return z / (1.0 + z)


def _format_ddmmyyyy_hhmm(dt: datetime) -> str:
    return dt.strftime("%d/%m/%Y %H:%M")


def _format_iso_utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _pick_weighted_other(
    rng: random.Random,
    options: tuple[str, ...],
    preferred: str,
    preferred_prob: float,
) -> str:
    """Return `preferred` with probability `preferred_prob`, else uniform among others."""
    others = [o for o in options if o != preferred]
    if not others or rng.random() < preferred_prob:
        return preferred
    return rng.choice(others)


def _build_lots(
    rng: random.Random,
    config: ScenarioConfig,
    base_time: datetime,
) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]], float]:
    """Generate ~20 raw material lots across suppliers A, B, C."""
    lot_ids = [f"LOT-2026-{130 + i:04d}" for i in range(config.n_lots)]

    # Ensure the planted lot_id exists when true_cause_type == "lot"
    if config.true_cause_type == "lot" and config.true_cause_value not in lot_ids:
        lot_ids[len(lot_ids) // 2] = config.true_cause_value

    # Balanced supplier assignment, pinning the bad lot to true_cause_supplier
    lot_suppliers: dict[str, str] = {}
    supplier_cycle = list(SUPPLIERS)
    rng.shuffle(supplier_cycle)
    idx = 0
    for lid in lot_ids:
        if config.true_cause_type == "lot" and lid == config.true_cause_value:
            lot_suppliers[lid] = config.true_cause_supplier
        else:
            lot_suppliers[lid] = supplier_cycle[idx % len(supplier_cycle)]
            idx += 1

    baseline_moisture = 1.6
    rows: list[dict[str, Any]] = []
    lookup: dict[str, dict[str, Any]] = {}

    for i, lid in enumerate(lot_ids):
        supplier = lot_suppliers[lid]
        received_dt = base_time + timedelta(
            days=rng.uniform(0, 14),
            hours=rng.uniform(0, 23),
            minutes=rng.randint(0, 59),
        )

        is_high_moisture_lot = (
            config.true_cause_type == "lot" and lid == config.true_cause_value
        )
        if is_high_moisture_lot:
            moisture = _clamp(rng.gauss(5.8, 0.22), 5.1, 6.6)
        else:
            moisture = _clamp(rng.gauss(baseline_moisture, 0.32), 0.7, 2.6)

        carbon = _clamp(rng.gauss(0.42, 0.028), 0.34, 0.50)

        row = {
            "lot_id": lid,
            "supplier": supplier,
            "received_at": _format_iso_utc(received_dt),
            "moisture_pct": round(moisture, 2),
            "carbon_pct": round(carbon, 3),
        }
        rows.append(row)
        lookup[lid] = {
            **row,
            "received_dt": received_dt,
            "order_idx": i,
        }

    # Sort chronologically for readability
    rows.sort(key=lambda r: r["received_at"])
    return rows, lookup, baseline_moisture


def _build_heats(
    rng: random.Random,
    config: ScenarioConfig,
    lot_lookup: dict[str, dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, int]]:
    """Generate ~60 furnace heats linking 1-2 raw material lots each."""
    all_lot_ids = list(lot_lookup.keys())
    supplier_lots: dict[str, list[str]] = {s: [] for s in SUPPLIERS}
    for lid, info in lot_lookup.items():
        supplier_lots[info["supplier"]].append(lid)

    target_supplier = config.true_cause_supplier
    other_suppliers = [s for s in SUPPLIERS if s != target_supplier]

    # Allocate heat slots per lot so the planted lot has clear statistical power
    # (~6 heats / ~500 units) while remaining realistic (~10% of production).
    heat_lot_lists: list[list[str]] = []
    if config.true_cause_type == "lot":
        bad_lot = config.true_cause_value
        n_bad_heats = max(5, round(config.n_heats * 0.10))
        for _ in range(n_bad_heats):
            heat_lot_lists.append([bad_lot])

        # Target supplier gets ~35-38% of total heats so confounding with F3 is vivid
        n_target_other = max(6, round(config.n_heats * 0.25))
        good_target_lots = [l for l in supplier_lots[target_supplier] if l != bad_lot]
        for h in range(n_target_other):
            primary = good_target_lots[h % len(good_target_lots)]
            if len(good_target_lots) > 1 and rng.random() < 0.35:
                secondary = rng.choice([l for l in good_target_lots if l != primary])
                heat_lot_lists.append([primary, secondary])
            else:
                heat_lot_lists.append([primary])

        # Remaining heats go to the other suppliers
        remaining = config.n_heats - len(heat_lot_lists)
        other_lots = [l for s in other_suppliers for l in supplier_lots[s]]
        for h in range(remaining):
            primary = other_lots[h % len(other_lots)]
            same_sup = supplier_lots[lot_lookup[primary]["supplier"]]
            if len(same_sup) > 1 and rng.random() < 0.35:
                secondary = rng.choice([l for l in same_sup if l != primary])
                heat_lot_lists.append([primary, secondary])
            else:
                heat_lot_lists.append([primary])
    else:
        # Balanced across all suppliers (35% target supplier when supplier is cause/confounded)
        n_target = max(12, round(config.n_heats * 0.36))
        t_lots = supplier_lots[target_supplier]
        for h in range(n_target):
            primary = t_lots[h % len(t_lots)]
            if len(t_lots) > 1 and rng.random() < 0.35:
                secondary = rng.choice([l for l in t_lots if l != primary])
                heat_lot_lists.append([primary, secondary])
            else:
                heat_lot_lists.append([primary])

        remaining = config.n_heats - len(heat_lot_lists)
        other_lots = [l for s in other_suppliers for l in supplier_lots[s]]
        for h in range(remaining):
            primary = other_lots[h % len(other_lots)]
            same_sup = supplier_lots[lot_lookup[primary]["supplier"]]
            if len(same_sup) > 1 and rng.random() < 0.35:
                secondary = rng.choice([l for l in same_sup if l != primary])
                heat_lot_lists.append([primary, secondary])
            else:
                heat_lot_lists.append([primary])

    # Assign furnaces, implementing routing confounding when confounder_type == "furnace".
    # Also enforce positivity (overlap) so at least 1 cause heat runs outside the
    # confounder furnace and several non-cause heats run inside it.
    furnace_assignments: list[str] = []
    for assigned_lots in heat_lot_lists:
        suppliers_in_heat = {lot_lookup[l]["supplier"] for l in assigned_lots}
        has_target_supplier = target_supplier in suppliers_in_heat

        if config.confounder_type == "furnace":
            if has_target_supplier:
                fid = _pick_weighted_other(
                    rng,
                    FURNACES,
                    config.confounder_value,
                    config.confounder_strength,
                )
            else:
                # Non-target suppliers mostly use the other furnaces (~12% on confounder)
                fid = _pick_weighted_other(
                    rng,
                    FURNACES,
                    config.confounder_value,
                    0.12,
                )
        else:
            fid = rng.choice(FURNACES)
        furnace_assignments.append(fid)

    # Guarantee minimum overlap for furnace confounding
    if config.confounder_type == "furnace":
        conf_f = config.confounder_value
        other_fs = [f for f in FURNACES if f != conf_f]
        if config.true_cause_type == "lot":
            bad_indices = [
                i for i, ls in enumerate(heat_lot_lists) if config.true_cause_value in ls
            ]
        else:
            bad_indices = [
                i
                for i, ls in enumerate(heat_lot_lists)
                if any(lot_lookup[l]["supplier"] == target_supplier for l in ls)
            ]
        if bad_indices and all(furnace_assignments[i] == conf_f for i in bad_indices):
            furnace_assignments[bad_indices[0]] = rng.choice(other_fs)
        if bad_indices and sum(
            1 for i in bad_indices if furnace_assignments[i] == conf_f
        ) < max(2, len(bad_indices) - 2):
            for i in bad_indices[1:]:
                if rng.random() < config.confounder_strength:
                    furnace_assignments[i] = conf_f

        good_indices = [
            i for i in range(len(heat_lot_lists)) if i not in bad_indices
        ]
        good_on_conf = [i for i in good_indices if furnace_assignments[i] == conf_f]
        if len(good_on_conf) < 4 and len(good_indices) >= 4:
            for i in rng.sample(
                [i for i in good_indices if i not in good_on_conf],
                4 - len(good_on_conf),
            ):
                furnace_assignments[i] = conf_f

    # Shuffle order of heat numbering so bad-lot heats aren't clustered only at H01..H06
    combined = list(zip(heat_lot_lists, furnace_assignments))
    rng.shuffle(combined)

    rows: list[dict[str, Any]] = []
    meta: list[dict[str, Any]] = []
    quirk_stats = {"lot_ids_whitespace_or_case": 0}

    for idx, (assigned_lots, fid) in enumerate(combined, start=1):
        heat_id = f"H{idx:02d}-{fid}"
        latest_received = max(lot_lookup[l]["received_dt"] for l in assigned_lots)
        start_dt = latest_received + timedelta(
            hours=rng.uniform(4, 72),
            minutes=rng.randint(0, 59),
        )
        duration_hours = rng.uniform(3.5, 6.5)
        end_dt = start_dt + timedelta(hours=duration_hours)

        peak_temp = _clamp(rng.gauss(1520.0, 18.0), 1475.0, 1565.0)
        cooling_rate = _clamp(rng.gauss(config.weak_factor_center, 3.2), 7.0, 23.0)

        # Format lot_ids semicolon-separated; inject subtle quirks in a subset
        raw_lot_str = ";".join(assigned_lots)
        if config.inject_format_quirks and rng.random() < 0.18:
            quirk_type = rng.choice(("spaces", "lower", "trailing"))
            if quirk_type == "spaces" and len(assigned_lots) > 1:
                raw_lot_str = " ; ".join(assigned_lots)
            elif quirk_type == "lower":
                raw_lot_str = raw_lot_str.lower()
            else:
                raw_lot_str = f" {raw_lot_str} "
            quirk_stats["lot_ids_whitespace_or_case"] += 1

        row = {
            "heat_id": heat_id,
            "furnace_id": fid,
            "lot_ids": raw_lot_str,
            "start_time": _format_ddmmyyyy_hhmm(start_dt),
            "end_time": _format_ddmmyyyy_hhmm(end_dt),
            "peak_temp": round(peak_temp, 1),
            "cooling_rate": round(cooling_rate, 2),
        }
        rows.append(row)

        avg_moisture = sum(lot_lookup[l]["moisture_pct"] for l in assigned_lots) / len(
            assigned_lots
        )
        has_bad_lot = (
            config.true_cause_type == "lot" and config.true_cause_value in assigned_lots
        )
        bad_lot_fraction = (
            (1.0 / len(assigned_lots)) if has_bad_lot else 0.0
        )
        suppliers = [lot_lookup[l]["supplier"] for l in assigned_lots]

        meta.append(
            {
                "heat_id": heat_id,
                "furnace_id": fid,
                "lot_ids_clean": assigned_lots,
                "suppliers": suppliers,
                "start_dt": start_dt,
                "end_dt": end_dt,
                "peak_temp": row["peak_temp"],
                "cooling_rate": row["cooling_rate"],
                "avg_moisture": avg_moisture,
                "bad_lot_fraction": bad_lot_fraction,
            }
        )

    return rows, meta, quirk_stats


def _choose_defect_type(
    rng: random.Random,
    primary_type: str,
    driven_by_cause: bool,
) -> str:
    """Assign a defect type; planted cause strongly favors the primary type."""
    others = [d for d in DEFECT_TYPES if d != primary_type]
    if driven_by_cause:
        if rng.random() < 0.84:
            return primary_type
        return rng.choice(others)
    # Baseline defects are spread across all categories
    weights = [0.25 if d == "crack" else 0.25 for d in DEFECT_TYPES]
    return rng.choices(DEFECT_TYPES, weights=weights, k=1)[0]


def _build_units(
    rng: random.Random,
    config: ScenarioConfig,
    heat_meta: list[dict[str, Any]],
    baseline_moisture: float,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Generate ~5,000 assembly/QC unit records linked to furnace heats."""
    base_logit = _logit(config.baseline_defect_rate)
    rows: list[dict[str, Any]] = []
    stats = {
        "missing_heat_id": 0,
        "heat_id_whitespace_or_case": 0,
        "total_defects": 0,
        "primary_defects": 0,
    }

    # Build unit->heat assignments roughly evenly with mild random size variation
    heat_weights = [rng.uniform(0.85, 1.15) for _ in heat_meta]
    selected_heats = rng.choices(heat_meta, weights=heat_weights, k=config.n_units)

    for u_idx, hm in enumerate(selected_heats, start=1):
        unit_id = f"U{u_idx:06d}"

        # Determine whether this unit belongs to the true cause's upstream group
        # (used for downstream confounder routing when confounder is line/shift/operator).
        in_cause_group = False
        if config.true_cause_type == "lot":
            in_cause_group = hm["bad_lot_fraction"] > 0
        elif config.true_cause_type == "supplier":
            in_cause_group = config.true_cause_value in hm["suppliers"]
        elif config.true_cause_type == "furnace":
            in_cause_group = hm["furnace_id"] == config.true_cause_value

        def route_downstream(
            factor_name: str,
            options: tuple[str, ...],
        ) -> str:
            if config.confounder_type == factor_name:
                prob = config.confounder_strength if in_cause_group else 0.12
                return _pick_weighted_other(rng, options, config.confounder_value, prob)
            return rng.choice(options)

        line = route_downstream("line", LINES)
        shift = route_downstream("shift", SHIFTS)
        operator = route_downstream("operator", OPERATORS)

        # If line is the true cause and shift/operator is the confounder
        if config.true_cause_type == "line":
            is_cause_line = line == config.true_cause_value
            if config.confounder_type == "shift":
                shift = _pick_weighted_other(
                    rng,
                    SHIFTS,
                    config.confounder_value,
                    config.confounder_strength if is_cause_line else 0.14,
                )
            elif config.confounder_type == "operator":
                operator = _pick_weighted_other(
                    rng,
                    OPERATORS,
                    config.confounder_value,
                    config.confounder_strength if is_cause_line else 0.10,
                )

        # Compute exact data-generating defect probability (no hard-coded outcomes!)
        cause_logit = 0.0
        moisture_logit = 0.0
        driven_by_cause = False

        if config.true_cause_type == "lot" and hm["bad_lot_fraction"] > 0:
            cause_logit = config.true_cause_log_odds * hm["bad_lot_fraction"]
            moisture_delta = max(0.0, hm["avg_moisture"] - baseline_moisture)
            moisture_logit = config.moisture_effect_log_odds * moisture_delta
            driven_by_cause = True
        elif config.true_cause_type == "supplier":
            sup_frac = hm["suppliers"].count(config.true_cause_value) / len(
                hm["suppliers"]
            )
            if sup_frac > 0:
                cause_logit = config.true_cause_log_odds * sup_frac
                driven_by_cause = True
        elif (
            config.true_cause_type == "furnace"
            and hm["furnace_id"] == config.true_cause_value
        ):
            cause_logit = config.true_cause_log_odds
            driven_by_cause = True
        elif config.true_cause_type == "line" and line == config.true_cause_value:
            cause_logit = config.true_cause_log_odds
            driven_by_cause = True
        elif config.true_cause_type == "shift" and shift == config.true_cause_value:
            cause_logit = config.true_cause_log_odds
            driven_by_cause = True
        elif (
            config.true_cause_type == "operator"
            and operator == config.true_cause_value
        ):
            cause_logit = config.true_cause_log_odds
            driven_by_cause = True

        # Weak continuous factor: high cooling_rate adds a small real effect
        # (centered so average cooling rate contributes ~0).
        cooling_delta = max(0.0, hm["cooling_rate"] - config.weak_factor_center)
        cooling_logit = config.weak_factor_log_odds * cooling_delta

        # Decoy intentionally has zero causal effect by default (decoy_bump_rate == 0.0)
        total_logit = base_logit + cause_logit + moisture_logit + cooling_logit
        defect_prob = _sigmoid(total_logit)

        is_defect = rng.random() < defect_prob
        inspection = "defect" if is_defect else "pass"
        defect_type = ""
        if is_defect:
            stats["total_defects"] += 1
            defect_type = _choose_defect_type(
                rng,
                config.defect_type_primary,
                driven_by_cause=driven_by_cause or cooling_delta >= 4.0,
            )
            if defect_type == config.defect_type_primary:
                stats["primary_defects"] += 1

        # Assembly timestamp: Unix epoch integer seconds after heat end_time
        assembly_dt = hm["end_dt"] + timedelta(
            hours=rng.uniform(0.5, 48.0),
            seconds=rng.randint(0, 59),
        )
        ts_epoch = int(assembly_dt.timestamp())

        # Torque: independent assembly metric (slight noise)
        torque = round(_clamp(rng.gauss(50.0, 2.5), 40.0, 60.0), 2)

        # ~3% missing heat_id
        if rng.random() < config.missing_heat_rate:
            raw_heat_id = ""
            stats["missing_heat_id"] += 1
        else:
            raw_heat_id = hm["heat_id"]
            if config.inject_format_quirks and rng.random() < 0.08:
                raw_heat_id = (
                    raw_heat_id.lower()
                    if rng.random() < 0.5
                    else f" {raw_heat_id} "
                )
                stats["heat_id_whitespace_or_case"] += 1

        rows.append(
            {
                "unit_id": unit_id,
                "line": line,
                "shift": shift,
                "operator": operator,
                "heat_id": raw_heat_id,
                "ts": ts_epoch,
                "torque": torque,
                "inspection": inspection,
                "defect_type": defect_type,
            }
        )

    return rows, stats


def generate_dataset(config: ScenarioConfig) -> GeneratedDataset:
    """Generate all three synthetic logs and ground truth for a ScenarioConfig."""
    rng = random.Random(config.seed)
    base_time = datetime(2026, 2, 1, 6, 0, 0, tzinfo=timezone.utc)

    raw_materials, lot_lookup, baseline_moisture = _build_lots(rng, config, base_time)
    furnaces, heat_meta, furnace_quirks = _build_heats(rng, config, lot_lookup)
    assembly_qc, unit_stats = _build_units(rng, config, heat_meta, baseline_moisture)

    # Compute concise descriptive ground-truth metadata (never used to cheat analysis)
    ground_truth: dict[str, Any] = {
        "simulated_data": True,
        "scenario_id": config.scenario_id,
        "seed": config.seed,
        "description": config.description,
        "true_cause": {
            "type": config.true_cause_type,
            "value": config.true_cause_value,
            "supplier": config.true_cause_supplier
            if config.true_cause_type in ("lot", "supplier")
            else None,
            "mechanism": "high_moisture"
            if config.true_cause_type == "lot"
            else "process_factor",
            "primary_defect_type": config.defect_type_primary,
            "log_odds_effect": config.true_cause_log_odds,
            "moisture_log_odds_per_pct": config.moisture_effect_log_odds,
        },
        "confounder": {
            "type": config.confounder_type,
            "value": config.confounder_value,
            "routing_affinity": config.confounder_strength,
            "true_log_odds_effect": 0.0,
        },
        "decoy": {
            "type": config.decoy_type,
            "value": config.decoy_value,
            "true_log_odds_effect": 0.0,
        },
        "weak_real_factor": {
            "name": config.weak_factor_name,
            "center": config.weak_factor_center,
            "log_odds_per_unit_above_center": config.weak_factor_log_odds,
        },
        "formats": {
            "raw_material.csv": {
                "timestamp_field": "received_at",
                "timestamp_format": "ISO 8601 UTC",
                "rows": len(raw_materials),
            },
            "furnace.csv": {
                "timestamp_fields": ["start_time", "end_time"],
                "timestamp_format": "DD/MM/YYYY HH:mm",
                "lot_ids_delimiter": ";",
                "rows": len(furnaces),
                "quirks_injected": furnace_quirks["lot_ids_whitespace_or_case"],
            },
            "assembly_qc.csv": {
                "timestamp_field": "ts",
                "timestamp_format": "unix_epoch_seconds",
                "rows": len(assembly_qc),
                "missing_heat_id_count": unit_stats["missing_heat_id"],
                "missing_heat_id_pct": round(
                    100.0 * unit_stats["missing_heat_id"] / max(1, len(assembly_qc)), 2
                ),
                "quirks_injected": unit_stats["heat_id_whitespace_or_case"],
            },
        },
        "summary": {
            "n_lots": len(raw_materials),
            "n_heats": len(furnaces),
            "n_units": len(assembly_qc),
            "total_defects": unit_stats["total_defects"],
            "overall_defect_rate": round(
                unit_stats["total_defects"] / max(1, len(assembly_qc)), 4
            ),
            "primary_defect_count": unit_stats["primary_defects"],
        },
        "config": config.to_dict(),
    }

    return GeneratedDataset(
        config=config,
        raw_materials=raw_materials,
        furnaces=furnaces,
        assembly_qc=assembly_qc,
        ground_truth=ground_truth,
    )


def _write_csv(path: Path, columns: list[str], rows: list[dict[str, Any]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


def write_dataset(dataset: GeneratedDataset, output_dir: Path | str) -> dict[str, Path]:
    """Write the three CSVs and ground_truth.json to output_dir."""
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    paths = {
        "raw_material": out / "raw_material.csv",
        "furnace": out / "furnace.csv",
        "assembly_qc": out / "assembly_qc.csv",
        "ground_truth": out / "ground_truth.json",
    }

    _write_csv(paths["raw_material"], RAW_MATERIAL_COLUMNS, dataset.raw_materials)
    _write_csv(paths["furnace"], FURNACE_COLUMNS, dataset.furnaces)
    _write_csv(paths["assembly_qc"], ASSEMBLY_QC_COLUMNS, dataset.assembly_qc)

    with paths["ground_truth"].open("w", encoding="utf-8") as f:
        json.dump(dataset.ground_truth, f, indent=2)

    return paths
