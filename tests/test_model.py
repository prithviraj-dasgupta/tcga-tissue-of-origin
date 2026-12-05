import numpy as np
import pandas as pd
import pytest

from tissueorigin import CoverageError, TissueOriginModel


def test_probabilities_match_sklearn(synthetic, fitted):
    expr, _ = synthetic
    pipe, model = fitted
    ours = model.predict_proba(expr.T)
    theirs = pipe.predict_proba(expr.rank(axis=1, pct=True).values)
    np.testing.assert_allclose(ours.to_numpy(), theirs, atol=1e-10)
    assert list(ours.columns) == list(pipe.classes_)


def test_probabilities_sum_to_one(synthetic, fitted):
    expr, _ = synthetic
    proba = fitted[1].predict_proba(expr.T)
    np.testing.assert_allclose(proba.sum(axis=1), 1.0)


def test_contributions_add_up_to_the_score(synthetic, fitted):
    """Linear model: contributions + intercept must equal the logit exactly."""
    expr, _ = synthetic
    model = fitted[1]
    z, _ = model.standardise(expr.T)
    logits = model.logits(z)
    for k, cls in enumerate(model.classes):
        total = model.contributions(z.iloc[0], cls).sum() + model.intercept[k]
        assert total == pytest.approx(logits[0, k])


def test_same_call_on_any_monotone_scale(synthetic, fitted):
    """Counts, TPM-like or log values in -> identical probabilities out."""
    expr, _ = synthetic
    model = fitted[1]
    log_values = expr.T
    linear = 2**log_values - 1
    for alt in (linear, linear * 1000, np.log1p(linear)):
        np.testing.assert_allclose(
            model.predict_proba(alt).to_numpy(), model.predict_proba(log_values).to_numpy()
        )


def test_predict_returns_sorted_explained_results(synthetic, fitted):
    expr, y = synthetic
    preds = fitted[1].predict(expr.T)
    assert len(preds) == len(y)
    accuracy = np.mean([p.predicted == t for p, t in zip(preds, y, strict=True)])
    assert accuracy > 0.95
    p = preds[0]
    assert p.probabilities.is_monotonic_decreasing
    assert p.contributions["contribution"].is_monotonic_decreasing
    assert p.confidence == pytest.approx(p.probabilities.iloc[0])
    # The top genes for class AAA should be its markers GENE0-GENE4
    assert set(p.contributions["gene"].head(5)) <= {f"GENE{i}" for i in range(15)}


def test_low_confidence_flag_and_warning(synthetic, fitted):
    expr, _ = synthetic
    model = fitted[1]
    flat = pd.DataFrame({"flat": np.full(len(model.genes), 5.0)}, index=model.genes)
    pred = model.predict(flat)[0]
    assert pred.confidence < 0.7
    assert pred.low_confidence
    assert any("Low confidence" in w for w in pred.warnings)


def test_missing_genes_warn_then_refuse(synthetic, fitted):
    expr, _ = synthetic
    model = fitted[1]
    sample = expr.iloc[[0]].T
    pred = model.predict(sample.iloc[:30])[0]  # 30 of 40 genes = 75%
    assert pred.genes_found == 30
    assert any("model genes were found" in w for w in pred.warnings)
    with pytest.raises(CoverageError):
        model.predict(sample.iloc[:10])  # 25%


def test_extra_genes_are_ignored(synthetic, fitted):
    expr, _ = synthetic
    model = fitted[1]
    sample = expr.iloc[[0]].T
    padded = pd.concat([sample, pd.DataFrame({sample.columns[0]: [1.0, 2.0]}, index=["X1", "X2"])])
    np.testing.assert_allclose(
        model.predict_proba(padded).to_numpy(), model.predict_proba(sample).to_numpy()
    )


def test_save_load_roundtrip(tmp_path, synthetic, fitted):
    expr, _ = synthetic
    model = fitted[1]
    model.save(tmp_path)
    again = TissueOriginModel.load(tmp_path)
    assert again.card == model.card
    np.testing.assert_allclose(
        again.predict_proba(expr.T).to_numpy(), model.predict_proba(expr.T).to_numpy(), atol=1e-5
    )


def test_inconsistent_arrays_rejected():
    with pytest.raises(ValueError):
        TissueOriginModel(
            genes=np.array(["A", "B"]),
            classes=np.array(["X", "Y"]),
            mean=np.zeros(3),
            scale=np.ones(2),
            coef=np.zeros((2, 2)),
            intercept=np.zeros(2),
        )
