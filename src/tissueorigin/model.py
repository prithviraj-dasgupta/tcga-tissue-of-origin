"""Load the shipped tissue-of-origin model, predict, and explain each call gene by gene.

The model is stored as plain arrays (no pickle), so prediction needs only NumPy and pandas:

    r      = rank percentile of each gene within its own sample (over the model's genes)
    z      = (r - mean) / scale            per gene, using training-set mean and SD
    logit  = z @ coef.T + intercept        one score per cancer type
    proba  = softmax(logit)

Ranking first makes the call identical whether a sample is given as counts, TPM, log2 or any
other transform that keeps the order of genes within the sample (see docs/decisions.md).

Because the model is linear, each gene's contribution to a cancer type's score is exactly
z_gene * coef[type, gene]. These are the exact SHAP values of the logit for a linear model with
the training-set mean as the background, so no approximation is needed.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from functools import lru_cache
from importlib import resources
from pathlib import Path

import numpy as np
import pandas as pd

from .cancer_types import full_name

MIN_COVERAGE = 0.5  # refuse if fewer than half of the model genes are present
WARN_COVERAGE = 0.9  # warn if fewer than 90% are present


class CoverageError(ValueError):
    """Too few of the model's genes are present in the input. The message is user-facing."""


@dataclass
class Prediction:
    """The result for one sample."""

    sample: str
    predicted: str
    confidence: float
    low_confidence: bool
    probabilities: pd.Series  # all cancer types, sorted high to low
    contributions: pd.DataFrame  # per gene, for the predicted type, sorted by contribution
    genes_found: int
    genes_total: int
    warnings: list[str] = field(default_factory=list)

    @property
    def predicted_name(self) -> str:
        return full_name(self.predicted)

    def top(self, k: int = 5) -> pd.Series:
        return self.probabilities.head(k)


class TissueOriginModel:
    def __init__(
        self,
        genes: np.ndarray,
        classes: np.ndarray,
        mean: np.ndarray,
        scale: np.ndarray,
        coef: np.ndarray,
        intercept: np.ndarray,
        card: dict | None = None,
    ) -> None:
        self.genes = np.asarray(genes).astype(str)
        self.classes = np.asarray(classes).astype(str)
        self.mean = np.asarray(mean, dtype=np.float64)
        self.scale = np.asarray(scale, dtype=np.float64)
        self.coef = np.asarray(coef, dtype=np.float64)
        self.intercept = np.asarray(intercept, dtype=np.float64)
        self.card = card or {}
        n_classes, n_genes = self.coef.shape
        if not (len(self.genes) == n_genes == len(self.mean) == len(self.scale)):
            raise ValueError("Model arrays disagree on the number of genes")
        if not (len(self.classes) == n_classes == len(self.intercept)):
            raise ValueError("Model arrays disagree on the number of classes")

    # ---- loading / saving -------------------------------------------------------------
    @classmethod
    def load(cls, directory: str | Path | None = None) -> TissueOriginModel:
        """Load model.npz and model_card.json (default: the copy shipped in the package)."""
        base = Path(directory) if directory else Path(str(resources.files("tissueorigin") / "data"))
        with np.load(base / "model.npz", allow_pickle=False) as npz:
            arrays = {k: npz[k] for k in npz.files}
        card_path = base / "model_card.json"
        card = json.loads(card_path.read_text()) if card_path.exists() else {}
        return cls(card=card, **arrays)

    def save(self, directory: str | Path) -> None:
        directory = Path(directory)
        directory.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(
            directory / "model.npz",
            genes=self.genes,
            classes=self.classes,
            mean=self.mean.astype("float32"),
            scale=self.scale.astype("float32"),
            coef=self.coef.astype("float32"),
            intercept=self.intercept.astype("float32"),
        )
        (directory / "model_card.json").write_text(json.dumps(self.card, indent=2) + "\n")

    @property
    def normalisation(self) -> str:
        return str(self.card.get("normalisation", "none"))

    @property
    def threshold(self) -> float:
        return float(self.card.get("low_confidence_threshold", 0.7))

    # ---- core maths -------------------------------------------------------------------
    def standardise(self, expr: pd.DataFrame) -> tuple[pd.DataFrame, pd.Series]:
        """genes x samples -> samples x model genes, as z-scores of within-sample ranks.

        Ranks are taken over the model genes present in each sample. Missing genes (or missing
        values) are then set to z = 0, the training-set mean, so they add nothing to any score.
        Returns the z-scores and the number of genes found per sample.
        """
        aligned = expr.reindex(self.genes)
        found = aligned.notna().sum(axis=0)
        if self.normalisation == "rank_pct":
            aligned = aligned.rank(axis=0, pct=True)
        z = (aligned.T - self.mean) / self.scale
        return z.fillna(0.0), found

    def logits(self, z: pd.DataFrame) -> np.ndarray:
        return z.to_numpy() @ self.coef.T + self.intercept

    def predict_proba(self, expr: pd.DataFrame) -> pd.DataFrame:
        """Probabilities, samples x cancer types, for a genes x samples table."""
        z, _ = self.standardise(expr)
        logit = self.logits(z)
        logit -= logit.max(axis=1, keepdims=True)
        p = np.exp(logit)
        p /= p.sum(axis=1, keepdims=True)
        return pd.DataFrame(p, index=z.index, columns=self.classes)

    def contributions(self, z_sample: pd.Series, cancer_type: str) -> pd.Series:
        """Each gene's additive contribution to one cancer type's score (logit)."""
        k = int(np.flatnonzero(self.classes == cancer_type)[0])
        return pd.Series(z_sample.to_numpy() * self.coef[k], index=self.genes)

    # ---- user-facing ------------------------------------------------------------------
    def predict(self, expr: pd.DataFrame) -> list[Prediction]:
        """Predict and explain every sample (column) of a genes x samples table."""
        z, found = self.standardise(expr)
        proba = self.predict_proba(expr)
        n_total = len(self.genes)
        results = []
        for sample in z.index:
            n_found = int(found[sample])
            coverage = n_found / n_total
            if coverage < MIN_COVERAGE:
                raise CoverageError(
                    f"Sample '{sample}' has only {n_found} of the {n_total} genes the model "
                    f"uses ({coverage:.0%}). At least {MIN_COVERAGE:.0%} are needed. Check that "
                    "the first column holds HGNC gene symbols (for example TP53, GATA3)."
                )
            probs = proba.loc[sample].sort_values(ascending=False)
            top_type, conf = str(probs.index[0]), float(probs.iloc[0])
            contrib = self.contributions(z.loc[sample], top_type)
            table = pd.DataFrame(
                {
                    "gene": self.genes,
                    "expression": expr.reindex(self.genes)[sample].to_numpy(),
                    "rank_pct": expr.reindex(self.genes)[sample].rank(pct=True).to_numpy(),
                    "z_score": z.loc[sample].to_numpy(),
                    "contribution": contrib.to_numpy(),
                }
            ).sort_values("contribution", ascending=False, ignore_index=True)
            warnings = []
            if conf < self.threshold:
                acc_below = self.card.get("test_accuracy_below_threshold")
                evidence = (
                    f" On held-out TCGA tumours, calls below this cut-off were right only "
                    f"{acc_below:.0%} of the time."
                    if acc_below is not None
                    else ""
                )
                warnings.append(
                    f"Low confidence ({conf:.2f}, below the {self.threshold:.2f} cut-off)."
                    f"{evidence} Treat the top few types as candidates, not an answer."
                )
            if coverage < WARN_COVERAGE:
                warnings.append(
                    f"Only {n_found} of {n_total} model genes were found ({coverage:.0%}). "
                    "Missing genes were set to the training average, which makes the call "
                    "less reliable."
                )
            results.append(
                Prediction(
                    sample=str(sample),
                    predicted=top_type,
                    confidence=conf,
                    low_confidence=conf < self.threshold,
                    probabilities=probs,
                    contributions=table,
                    genes_found=n_found,
                    genes_total=n_total,
                    warnings=warnings,
                )
            )
        return results


@lru_cache(maxsize=1)
def load_model() -> TissueOriginModel:
    """The packaged model, loaded once."""
    return TissueOriginModel.load()


def load_examples() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Bundled example profiles (genes x samples) and their info table."""
    base = resources.files("tissueorigin") / "data"
    expr = pd.read_csv(str(base / "examples.csv"), index_col=0)
    info = pd.read_csv(str(base / "examples_info.csv"))
    return expr, info


def from_sklearn(pipeline, genes, card: dict | None = None) -> TissueOriginModel:
    """Convert a fitted make_pipeline(StandardScaler(), LogisticRegression()) to the plain model.

    `genes` are the column names the pipeline was trained on, in order. Set
    card["normalisation"] = "rank_pct" if the training matrix was within-sample ranks.
    """
    scaler, lr = pipeline[0], pipeline[-1]
    return TissueOriginModel(
        genes=np.asarray(genes),
        classes=lr.classes_.astype(str),
        mean=scaler.mean_,
        scale=scaler.scale_,
        coef=lr.coef_,
        intercept=lr.intercept_,
        card=card,
    )
