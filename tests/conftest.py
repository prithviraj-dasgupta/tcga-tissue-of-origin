"""Shared fixtures: a tiny synthetic dataset and a model trained on it (no real data needed)."""

import numpy as np
import pandas as pd
import pytest
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from tissueorigin import from_sklearn

N_GENES = 40
CLASSES = ["AAA", "BBB", "CCC"]


@pytest.fixture(scope="session")
def synthetic():
    """60 samples x 40 genes, log2-like values; each class has 5 marker genes switched on."""
    rng = np.random.default_rng(0)
    genes = [f"GENE{i}" for i in range(N_GENES)]
    y = np.repeat(CLASSES, 20)
    x = rng.normal(5, 1, size=(len(y), N_GENES)).clip(min=0)
    for k, cls in enumerate(CLASSES):
        x[y == cls, k * 5 : k * 5 + 5] += 4
    expr = pd.DataFrame(x, index=[f"S{i}" for i in range(len(y))], columns=genes)
    return expr, y


@pytest.fixture(scope="session")
def fitted(synthetic):
    """(sklearn pipeline trained on within-sample ranks, equivalent TissueOriginModel)."""
    expr, y = synthetic
    ranks = expr.rank(axis=1, pct=True)
    pipe = make_pipeline(StandardScaler(), LogisticRegression(C=1.0, max_iter=2000))
    pipe.fit(ranks.values, y)
    card = {"normalisation": "rank_pct", "low_confidence_threshold": 0.7}
    return pipe, from_sklearn(pipe, expr.columns, card)
