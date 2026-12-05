"""Checks on the real model and example profiles that ship with the package."""

from tissueorigin import CANCER_TYPES, load_examples, load_model


def test_model_shape_and_card():
    model = load_model()
    assert model.coef.shape == (33, 2000)
    assert set(model.classes) == set(CANCER_TYPES)
    assert model.normalisation == "rank_pct"
    assert 0.5 <= model.threshold <= 0.95
    assert model.card["test_accuracy"] > 0.95
    for g in ["NLGN4Y", "PRKY", "TSIX", "XIST"]:  # sex-linked genes were removed
        assert g not in set(model.genes)


def test_examples_cover_every_type_and_need_no_missing_genes():
    expr, info = load_examples()
    assert list(expr.columns) == list(info["sample"])
    primaries = info[info["sample_kind"].str.startswith("primary")]
    assert set(primaries["true_type"]) == set(CANCER_TYPES)
    assert set(load_model().genes) == set(expr.index)


def test_primary_examples_are_predicted_correctly():
    expr, info = load_examples()
    preds = load_model().predict(expr)
    for pred, (_, row) in zip(preds, info.iterrows(), strict=True):
        if row["sample_kind"].startswith("primary"):
            assert pred.predicted == row["true_type"], row["sample"]


def test_known_marker_genes_drive_the_calls():
    """Sanity check against textbook markers (thyroid TG, melanoma SOX10, prostate NKX3-1)."""
    expr, info = load_examples()
    model = load_model()
    for cancer, marker in [("THCA", "TG"), ("SKCM", "SOX10"), ("PRAD", "NKX3-1")]:
        sample = info.loc[info["true_type"].eq(cancer), "sample"].iloc[0]
        pred = model.predict(expr[[sample]])[0]
        assert marker in set(pred.contributions["gene"].head(10)), cancer


def test_wrong_metastasis_examples_are_flagged_low_confidence():
    expr, info = load_examples()
    preds = load_model().predict(expr)
    for pred, (_, row) in zip(preds, info.iterrows(), strict=True):
        if row["sample_kind"] == "metastasis" and pred.predicted != row["true_type"]:
            assert pred.low_confidence, row["sample"]
