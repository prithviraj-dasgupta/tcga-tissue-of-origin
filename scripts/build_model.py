"""Build the model and example files that ship with the `tissueorigin` package and the web demo.

This needs the raw TCGA files on disk (about 330 MB, not in the repo):
    bash analysis/00_download_data.sh      # writes data/raw/expression.xena.gz and survival.tsv

Then run, from the repo root:
    uv run --extra train python scripts/build_model.py

What it does (same recipe as analysis/04 and 05, see docs/decisions.md):
  1. Primary tumours, one per patient, the same fixed 80/20 split as analysis/01 (seed 42).
  2. Drop the four sex-linked genes (NLGN4Y, PRKY, TSIX, XIST) found in analysis/04.
  3. Keep the 2,000 most variable genes in the training set.
  4. NEW for the tool: convert each sample to within-sample rank percentiles over those 2,000
     genes, so the model does not care whether values are counts, TPM or log2 (docs/decisions.md).
  5. Standardise + multinomial logistic regression (C = 0.1), trained on the training set only,
     so the test-set numbers in the README describe exactly the model that ships.
  6. Choose the low-confidence threshold from 5-fold out-of-fold predictions on the training set
     (not the test set), then report how it behaves on the test set and on TCGA metastases.
  7. Save a small, pickle-free model file plus a handful of example profiles from the test set
     and from metastases that the model never saw.

Outputs (src/tissueorigin/data/): model.npz, model_card.json, examples.csv, examples_info.csv
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from tissueorigin.model import from_sklearn

RAW = Path("data/raw")
OUT = Path("src/tissueorigin/data")
SEED = 42
N_GENES = 2000
MIN_SAMPLES_PER_TYPE = 30
MIN_MEAN_LOG2 = 1.0
SEX_GENES = ["NLGN4Y", "PRKY", "TSIX", "XIST"]  # found from the data in analysis/04
TARGET_ACCURACY_ABOVE_THRESHOLD = 0.97  # see docs/decisions.md (D5)


def read_samples(path: Path, samples: list[str]) -> pd.DataFrame:
    """Read selected sample columns of the genes x samples Xena matrix, as samples x genes."""
    chunks = [
        c.astype("float32")
        for c in pd.read_csv(
            path, sep="\t", index_col=0, usecols=["sample", *samples], chunksize=2000
        )
    ]
    return pd.concat(chunks).T


def rank_within_sample(x: pd.DataFrame) -> pd.DataFrame:
    """samples x genes -> each gene's percentile rank within its own sample (ties averaged)."""
    return x.rank(axis=1, pct=True)


def main() -> None:
    expr_path = RAW / "expression.xena.gz"
    header = pd.read_csv(expr_path, sep="\t", index_col=0, nrows=0).columns
    code = header.str[13:15]

    # 1. Primary tumours, same filters and split as analysis/01_prepare_data.py
    expr = read_samples(expr_path, list(header[code.isin(["01", "03"])]))
    expr = expr.loc[:, expr.notna().all()]
    expr = expr.loc[:, expr.mean() >= MIN_MEAN_LOG2]
    expr = expr.loc[:, ~expr.columns.duplicated()]

    surv = pd.read_csv(RAW / "survival.tsv", sep="\t")
    patient_to_type = surv.drop_duplicates("_PATIENT").set_index("_PATIENT")[
        "cancer type abbreviation"
    ]
    labels = pd.DataFrame({"sample": expr.index, "patient": expr.index.str[:12]})
    labels["cancer_type"] = labels["patient"].map(patient_to_type)
    labels = labels.dropna(subset=["cancer_type"]).drop_duplicates("patient")
    counts = labels["cancer_type"].value_counts()
    labels = labels[labels["cancer_type"].isin(counts[counts >= MIN_SAMPLES_PER_TYPE].index)]
    _, test_idx = train_test_split(
        labels.index, test_size=0.2, stratify=labels["cancer_type"], random_state=SEED
    )
    labels["split"] = "train"
    labels.loc[test_idx, "split"] = "test"
    labels = labels.set_index("sample")
    expr = expr.loc[labels.index]
    print(f"{len(labels)} tumours, {labels['cancer_type'].nunique()} types, {expr.shape[1]} genes")

    # 2-3. Drop sex-linked genes, keep the 2,000 most variable genes (training set only)
    expr = expr.drop(columns=[g for g in SEX_GENES if g in expr.columns])
    train = (labels["split"] == "train").values
    genes = list(expr[train].var().sort_values(ascending=False).index[:N_GENES])
    X_tr = rank_within_sample(expr.loc[train, genes]).values
    X_te = rank_within_sample(expr.loc[~train, genes]).values
    y_tr = labels.loc[train, "cancer_type"].values
    y_te = labels.loc[~train, "cancer_type"].values

    # 5. Fit
    def make_model():
        return make_pipeline(StandardScaler(), LogisticRegression(C=0.1, max_iter=3000))

    model = make_model().fit(X_tr, y_tr)
    proba_te = model.predict_proba(X_te)
    pred_te = model.classes_[proba_te.argmax(1)]
    acc = accuracy_score(y_te, pred_te)
    f1 = f1_score(y_te, pred_te, average="macro")
    print(f"Test accuracy {acc:.3f}, macro-F1 {f1:.3f}")

    # 6. Low-confidence threshold from out-of-fold training predictions
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    oof = cross_val_predict(make_model(), X_tr, y_tr, cv=cv, method="predict_proba", n_jobs=-1)
    oof_conf = oof.max(1)
    oof_ok = model.classes_[oof.argmax(1)] == y_tr
    # Lowest threshold (on a 0.05 grid) at which out-of-fold calls at or above it are >= 97% right
    threshold = next(
        t
        for t in np.round(np.arange(0.30, 0.96, 0.05), 2)
        if oof_ok[oof_conf >= t].mean() >= TARGET_ACCURACY_ABOVE_THRESHOLD
    )
    conf_te = proba_te.max(1)
    ok_te = pred_te == y_te
    hi = conf_te >= threshold
    print(
        f"Threshold {threshold}: test calls above it {hi.mean():.1%} of tumours, "
        f"accuracy {ok_te[hi].mean():.3f}; below it accuracy {ok_te[~hi].mean():.3f}"
    )

    # Metastases (code 06), patients not in the training set, for examples and a sanity check
    met = read_samples(expr_path, list(header[code == "06"]))
    met = met.loc[:, ~met.columns.duplicated()][genes]
    info = pd.DataFrame({"patient": met.index.str[:12]}, index=met.index)
    info["cancer_type"] = info["patient"].map(patient_to_type)
    keep = (
        info["cancer_type"].notna()
        & ~info["patient"].isin(set(labels.loc[train, "patient"]))
        & met.notna().all(axis=1)
    )
    info, met = info[keep], met[keep]
    info = info[~info["patient"].duplicated()]
    met = met.loc[info.index]
    met_proba = model.predict_proba(rank_within_sample(met).values)
    info["predicted"] = model.classes_[met_proba.argmax(1)]
    info["confidence"] = met_proba.max(1)
    info["correct"] = info["predicted"] == info["cancer_type"]
    met_hi = info["confidence"] >= threshold
    print(
        f"Metastases: {len(info)}, accuracy {info['correct'].mean():.3f}; "
        f"above threshold {met_hi.mean():.1%} with accuracy "
        f"{info.loc[met_hi, 'correct'].mean():.3f}; "
        f"below threshold accuracy {info.loc[~met_hi, 'correct'].mean():.3f}"
    )

    # Robustness: the same test tumours re-expressed on other scales should get the same call
    linear = (2 ** expr.loc[~train, genes] - 1).clip(lower=0)  # undo log2(x + 1)
    # For comparison, the analysis model (no ranking) fitted on the same genes
    raw_model = make_model().fit(expr.loc[train, genes].values, y_tr)
    raw_pred = raw_model.predict(expr.loc[~train, genes].values)
    robustness, raw_robustness = {}, {}
    for name, alt in {
        "unlogged values": linear,
        "values x 1000, then log2(x + 1)": np.log2(linear * 1000 + 1),
        "natural log(x + 1)": np.log1p(linear),
    }.items():
        same = model.predict(rank_within_sample(alt).values) == pred_te
        robustness[name] = round(float(same.mean()), 4)
        raw_same = raw_model.predict(alt.values) == raw_pred
        raw_robustness[name] = round(float(raw_same.mean()), 4)
        print(
            f"Same call when test data are given as {name}: {same.mean():.3f} "
            f"(analysis model without ranking: {raw_same.mean():.3f})"
        )

    # 7. Save the model without pickle: plain arrays + JSON metadata
    card = {
        "model": (
            "Within-sample rank percentiles, then standardise + multinomial logistic "
            "regression (scikit-learn, C=0.1)"
        ),
        "normalisation": "rank_pct",
        "version": "0.1.0",
        "built": date.today().isoformat(),
        "scikit_learn_version": sklearn.__version__,
        "training_data": "TCGA PanCanAtlas RNA-seq (UCSC Xena), primary tumours, one per patient",
        "input_scale": (
            "any per-sample monotone scale (counts, TPM, log2); trained on TCGA PanCanAtlas "
            "log2(normalised RSEM + 1); HGNC gene symbols as in TCGA"
        ),
        "same_call_on_rescaled_test_data": robustness,
        "analysis_model_same_call_on_rescaled_test_data": raw_robustness,
        "n_genes": len(genes),
        "n_classes": len(model.classes_),
        "n_train": int(train.sum()),
        "n_test": int((~train).sum()),
        "sex_linked_genes_removed": SEX_GENES,
        "test_accuracy": round(float(acc), 4),
        "test_macro_f1": round(float(f1), 4),
        "low_confidence_threshold": float(threshold),
        "threshold_rule": (
            "lowest value on a 0.05 grid where 5-fold out-of-fold training predictions at or "
            f"above it are at least {TARGET_ACCURACY_ABOVE_THRESHOLD:.0%} correct"
        ),
        "test_share_above_threshold": round(float(hi.mean()), 4),
        "test_accuracy_above_threshold": round(float(ok_te[hi].mean()), 4),
        "test_accuracy_below_threshold": round(float(ok_te[~hi].mean()), 4),
        "metastases_n": int(len(info)),
        "metastases_accuracy": round(float(info["correct"].mean()), 4),
        "metastases_accuracy_above_threshold": round(float(info.loc[met_hi, "correct"].mean()), 4),
        "metastases_accuracy_below_threshold": round(float(info.loc[~met_hi, "correct"].mean()), 4),
    }
    from_sklearn(model, genes, card).save(OUT)

    # Examples: one test-set primary per cancer type (the most typical: median confidence),
    # plus metastases the model never saw: one confident correct call and the wrong calls.
    rows = []
    test_df = pd.DataFrame(
        {"true": y_te, "pred": pred_te, "conf": conf_te}, index=labels.index[~train]
    )
    for ct, grp in test_df[test_df["true"] == test_df["pred"]].groupby("true"):
        s = (grp["conf"] - grp["conf"].median()).abs().idxmin()
        rows.append((s, ct, "primary tumour (held-out test set)"))
    right = info[info["correct"]].sort_values("confidence", ascending=False)
    rows.append((right.index[0], right.iloc[0]["cancer_type"], "metastasis"))
    for s, r in info[~info["correct"]].sort_values("confidence").head(3).iterrows():
        rows.append((s, r["cancer_type"], "metastasis"))
    ex_info = pd.DataFrame(rows, columns=["sample", "true_type", "sample_kind"])
    all_expr = pd.concat([expr.loc[~train, genes], met])
    examples = all_expr.loc[ex_info["sample"]].T.round(3)
    examples.index.name = "gene"
    examples.to_csv(OUT / "examples.csv")
    ex_info.to_csv(OUT / "examples_info.csv", index=False)
    print(f"Saved model and {len(ex_info)} examples to {OUT}/")


if __name__ == "__main__":
    main()
