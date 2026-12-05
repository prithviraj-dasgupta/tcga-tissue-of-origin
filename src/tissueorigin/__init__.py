"""Predict a tumour's tissue of origin from its RNA-seq profile. Research demo, not a diagnostic."""

from .cancer_types import CANCER_TYPES, full_name
from .io import InputError, read_expression
from .model import (
    CoverageError,
    Prediction,
    TissueOriginModel,
    from_sklearn,
    load_examples,
    load_model,
)

__version__ = "0.1.0"

__all__ = [
    "CANCER_TYPES",
    "CoverageError",
    "InputError",
    "Prediction",
    "TissueOriginModel",
    "from_sklearn",
    "full_name",
    "load_examples",
    "load_model",
    "read_expression",
]
