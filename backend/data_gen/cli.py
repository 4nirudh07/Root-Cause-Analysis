"""CLI entry point to generate synthetic RootTrace datasets.

Usage:
    python -m backend.data_gen.cli
    python -m backend.data_gen.cli --seed 101 --out backend/data/custom
    python -m backend.data_gen.cli --random --seed 7 --out backend/data/random_7
"""

from __future__ import annotations

import argparse
from pathlib import Path

from .config import default_scenario_config, generate_random_scenario_config
from .generator import generate_dataset, write_dataset


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate synthetic multi-stage production CSVs for RootTrace."
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Deterministic random seed (default: 42).",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("backend/data"),
        help="Output directory for CSVs and ground_truth.json (default: backend/data).",
    )
    parser.add_argument(
        "--random",
        action="store_true",
        help="Generate a random scenario instead of the flagship default scenario.",
    )
    args = parser.parse_args()

    config = (
        generate_random_scenario_config(args.seed)
        if args.random
        else default_scenario_config(args.seed)
    )
    dataset = generate_dataset(config)
    paths = write_dataset(dataset, args.out)

    gt = dataset.ground_truth
    print(f"Generated scenario: {gt['scenario_id']} (seed={gt['seed']})")
    print(
        f"  True cause : {gt['true_cause']['type']}={gt['true_cause']['value']} "
        f"(defect={gt['true_cause']['primary_defect_type']})"
    )
    print(
        f"  Confounder : {gt['confounder']['type']}={gt['confounder']['value']} "
        f"(affinity={gt['confounder']['routing_affinity']:.0%})"
    )
    print(f"  Decoy      : {gt['decoy']['type']}={gt['decoy']['value']}")
    print(f"  Weak factor: {gt['weak_real_factor']['name']}")
    print(
        f"  Counts     : {gt['summary']['n_lots']} lots, "
        f"{gt['summary']['n_heats']} heats, {gt['summary']['n_units']} units, "
        f"{gt['summary']['total_defects']} defects "
        f"({gt['summary']['overall_defect_rate']:.2%})"
    )
    print("Files written:")
    for label, path in paths.items():
        print(f"  - {label}: {path}")


if __name__ == "__main__":
    main()
