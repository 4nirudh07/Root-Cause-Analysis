"""RootTrace analysis engine package (IND06)."""

from .benchmark import run_benchmark
from .corrected import compute_corrected_ranking
from .counterfactual import compute_counterfactual
from .evidence import get_evidence_for_factor
from .ingest import (
    DataBundle,
    build_unit_lineage,
    load_and_join_directory,
    load_and_join_frames,
    load_and_join_memory,
)
from .naive import compute_naive_ranking
from .pipeline import AnalysisResult, analyze_bundle

__all__ = [
    "DataBundle",
    "AnalysisResult",
    "load_and_join_directory",
    "load_and_join_frames",
    "load_and_join_memory",
    "build_unit_lineage",
    "compute_naive_ranking",
    "compute_corrected_ranking",
    "compute_counterfactual",
    "get_evidence_for_factor",
    "analyze_bundle",
    "run_benchmark",
]
