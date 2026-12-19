"""Synthetic data generation package for RootTrace."""

from .config import (
    ScenarioConfig,
    default_scenario_config,
    generate_random_scenario_config,
)
from .generator import GeneratedDataset, generate_dataset, write_dataset

__all__ = [
    "ScenarioConfig",
    "GeneratedDataset",
    "default_scenario_config",
    "generate_random_scenario_config",
    "generate_dataset",
    "write_dataset",
]
