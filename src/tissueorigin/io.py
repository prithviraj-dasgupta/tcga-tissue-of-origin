"""Read expression tables from CSV/TSV files or pasted text into a genes x samples DataFrame."""

from __future__ import annotations

import io
from collections.abc import Iterable
from pathlib import Path

import numpy as np
import pandas as pd

# Per-sample expression values (counts, TPM, log2) are almost never negative. TCGA PanCanAtlas
# has about 1% slightly negative values after batch correction. A table where many values are
# negative is z-scored or log-ratio data, whose within-sample order means something else.
MAX_NEGATIVE_FRACTION = 0.25


class InputError(ValueError):
    """The uploaded or pasted table cannot be used as model input. The message is user-facing."""


def _parse(text: str) -> pd.DataFrame:
    first = text.lstrip().splitlines()[0] if text.strip() else ""
    sep = "\t" if "\t" in first else ","
    try:
        df = pd.read_csv(io.StringIO(text), sep=sep, index_col=0)
    except Exception as exc:  # pandas raises several error types for malformed text
        raise InputError(f"Could not read the table: {exc}") from exc
    if df.empty or df.shape[1] == 0:
        raise InputError(
            "The table needs at least two columns: gene symbols in the first column and one "
            "column of expression values per sample."
        )
    return df


def orient(df: pd.DataFrame, model_genes: Iterable[str]) -> pd.DataFrame:
    """Return genes x samples, flipping a samples x genes table if its columns are the genes."""
    genes = set(model_genes)
    in_index = df.index.astype(str).isin(genes).sum()
    in_columns = df.columns.astype(str).isin(genes).sum()
    return df.T if in_columns > in_index else df


def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Numeric genes x samples table with unique, stripped gene symbols."""
    df = df.copy()
    df.index = df.index.astype(str).str.strip()
    df.columns = [str(c).strip() for c in df.columns]
    numeric = df.apply(pd.to_numeric, errors="coerce")
    bad = numeric.isna() & df.notna()
    if bad.to_numpy().any():
        col = numeric.columns[bad.any(axis=0)][0]
        raise InputError(
            f"Sample column '{col}' contains values that are not numbers. Every column after the "
            "gene column must hold expression values."
        )
    if df.index.duplicated().any():
        numeric = numeric.groupby(level=0).mean()  # same symbol listed twice: average it
    values = numeric.to_numpy(dtype=float)
    if np.mean(values[~np.isnan(values)] < 0) > MAX_NEGATIVE_FRACTION:
        raise InputError(
            "More than a quarter of the values are negative, which suggests z-scores or log fold "
            "changes. The model needs per-sample expression levels: counts, TPM, FPKM or their "
            "log are all fine."
        )
    return numeric


def read_expression(source: str | Path, model_genes: Iterable[str]) -> pd.DataFrame:
    """Read a file path, or raw CSV/TSV text, into a clean genes x samples DataFrame."""
    if isinstance(source, Path) or (isinstance(source, str) and "\n" not in source):
        path = Path(source)
        if not path.exists():
            raise InputError(f"File not found: {path}")
        text = path.read_text(encoding="utf-8-sig")
    else:
        text = source
    model_genes = list(model_genes)
    return clean(orient(_parse(text), model_genes))
