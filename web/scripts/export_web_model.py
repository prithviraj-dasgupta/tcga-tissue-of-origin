"""Export the shipped Python model to JSON for the web app, plus reference predictions for tests.

Run from the repository root:

    uv run python web/scripts/export_web_model.py

It writes:
  web/public/model.json                 the model weights (same numbers as model.npz)
  web/public/examples.csv               the bundled example tumours
  web/public/examples_info.json         their known TCGA labels
  web/src/lib/__fixtures__/reference.json
      what the Python package predicts for every example (plus rescaled and gene-dropped
      copies). The TypeScript tests must reproduce these numbers.
"""

from __future__ import annotations

import json
import shutil
from importlib import resources
from pathlib import Path

import numpy as np
import pandas as pd

from tissueorigin import CANCER_TYPES, load_examples, load_model

WEB = Path(__file__).resolve().parents[1]
N_TOP_GENES = 15


def f32(values: np.ndarray) -> list[float]:
    """Shortest decimal that rounds back to the same float32 (the web app applies Math.fround)."""
    return [float(np.format_float_positional(np.float32(v), unique=True)) for v in values]


def export_model(model) -> None:
    out = {
        "version": model.card.get("version"),
        "genes": model.genes.tolist(),
        "classes": model.classes.tolist(),
        "classNames": {c: CANCER_TYPES[c] for c in model.classes},
        "mean": f32(model.mean),
        "scale": f32(model.scale),
        "intercept": f32(model.intercept),
        "coef": [f32(row) for row in model.coef],
        "card": model.card,
    }
    (WEB / "public" / "model.json").write_text(json.dumps(out, separators=(",", ":")))


def reference(model, expr: pd.DataFrame) -> list[dict]:
    rows = []
    for p in model.predict(expr):
        top = p.contributions.head(N_TOP_GENES)
        rows.append(
            {
                "sample": p.sample,
                "predicted": p.predicted,
                "confidence": p.confidence,
                "lowConfidence": bool(p.low_confidence),
                "genesFound": p.genes_found,
                "probabilities": {k: float(v) for k, v in p.probabilities.items()},
                "topGenes": [
                    {"gene": g, "contribution": float(c), "zScore": float(z)}
                    for g, c, z in zip(
                        top["gene"], top["contribution"], top["z_score"], strict=True
                    )
                ],
                "nWarnings": len(p.warnings),
            }
        )
    return rows


def main() -> None:
    model = load_model()
    export_model(model)

    expr, info = load_examples()
    data = resources.files("tissueorigin") / "data"
    shutil.copyfile(str(data / "examples.csv"), WEB / "public" / "examples.csv")
    (WEB / "public" / "examples_info.json").write_text(
        json.dumps(info.to_dict(orient="records"), indent=1)
    )

    rng = np.random.default_rng(0)
    model_genes = [g for g in model.genes if g in expr.index]
    dropped = rng.choice(model_genes, size=int(0.3 * len(model_genes)), replace=False)
    first = expr.columns[:5]
    cases = {
        "examples": reference(model, expr),
        # Unlogged values: ranks are unchanged, so calls must be identical.
        "unlogged": reference(model, np.exp2(expr[first]) - 1),
        # 30% of model genes missing: they are set to the training mean (z = 0).
        "dropped": reference(model, expr.loc[~expr.index.isin(dropped), first]),
    }
    fixtures = WEB / "src" / "lib" / "__fixtures__"
    fixtures.mkdir(parents=True, exist_ok=True)
    (fixtures / "reference.json").write_text(json.dumps(cases))
    (fixtures / "dropped_genes.json").write_text(json.dumps(sorted(dropped.tolist())))
    print(f"Wrote model ({len(model.genes)} genes, {len(model.classes)} types) and fixtures.")


if __name__ == "__main__":
    main()
