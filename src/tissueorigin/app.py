"""Gradio web demo. Run locally with `uv run --extra app python -m tissueorigin.app`."""

from __future__ import annotations

import tempfile
from pathlib import Path

import gradio as gr
import pandas as pd

from .cancer_types import full_name
from .io import InputError, read_expression
from .model import CoverageError, Prediction, load_examples, load_model

MODEL = load_model()
EXAMPLES, EXAMPLE_INFO = load_examples()
N_GENES_SHOWN = 15

DISCLAIMER = (
    "**Research demo, not a diagnostic.** Trained and tested only on TCGA tumours. "
    "It has not been validated on any other cohort, sequencing protocol or clinical sample, "
    "and must not be used to make decisions about patients."
)


def _example_label(row: pd.Series) -> str:
    return f"{row['true_type']}: {row['sample_kind']} ({row['sample']})"


EXAMPLE_CHOICES = [_example_label(r) for _, r in EXAMPLE_INFO.iterrows()]


def _template_file() -> str:
    """A one-sample CSV in the expected format, for users to download and copy."""
    path = Path(tempfile.gettempdir()) / "tissueorigin_example_input.csv"
    if not path.exists():
        first = EXAMPLE_INFO.iloc[0]["sample"]
        EXAMPLES[[first]].to_csv(path)
    return str(path)


def _verdict(pred: Prediction, true_type: str | None) -> str:
    lines = [f"## {pred.predicted_name}", f"**Confidence:** {pred.confidence:.2f}"]
    if true_type is not None:
        mark = "matches" if true_type == pred.predicted else "does **not** match"
        lines.append(f"**Known TCGA label:** {full_name(true_type)}, which {mark} the prediction.")
    lines.append(f"Model genes found in this sample: {pred.genes_found} of {pred.genes_total}.")
    for w in pred.warnings:
        lines.append(f"> ⚠️ {w}")
    return "\n\n".join(lines)


def _gene_table(pred: Prediction) -> pd.DataFrame:
    top = pred.contributions.head(N_GENES_SHOWN).copy()
    top["rank_in_sample_%"] = (100 * top["rank_pct"]).round(0)
    top["vs typical TCGA tumour"] = top["z_score"].map(lambda z: "higher" if z > 0 else "lower")
    cols = ["gene", "expression", "rank_in_sample_%", "vs typical TCGA tumour", "contribution"]
    return top[cols].round(2)


def _render(predictions: list[Prediction], sample: str | None, true_types: dict[str, str]):
    if not predictions:
        return "", {}, None, None
    by_name = {p.sample: p for p in predictions}
    pred = by_name.get(sample) or predictions[0]
    label = {full_name(t): float(p) for t, p in pred.top(5).items()}
    plot = _gene_table(pred)[["gene", "contribution"]]
    return _verdict(pred, true_types.get(pred.sample)), label, _gene_table(pred), plot


def _summary(predictions: list[Prediction]) -> pd.DataFrame:
    return pd.DataFrame(
        {
            "sample": [p.sample for p in predictions],
            "predicted": [p.predicted for p in predictions],
            "confidence": [round(p.confidence, 2) for p in predictions],
            "second choice": [p.probabilities.index[1] for p in predictions],
            "low confidence": ["yes" if p.low_confidence else "" for p in predictions],
        }
    )


def run_example(choice: str):
    row = EXAMPLE_INFO.iloc[EXAMPLE_CHOICES.index(choice)]
    preds = MODEL.predict(EXAMPLES[[row["sample"]]])
    true_types = {row["sample"]: row["true_type"]}
    verdict, label, table, plot = _render(preds, None, true_types)
    return verdict, label, table, plot


def run_upload(file):
    empty = ("", {}, None, None, None, gr.update(choices=[], value=None), [])
    if file is None:
        return ("Upload a file first.", *empty[1:])
    try:
        expr = read_expression(Path(file), MODEL.genes)
        preds = MODEL.predict(expr)
    except (InputError, CoverageError) as exc:
        return (f"**Could not use this file.** {exc}", *empty[1:])
    names = [p.sample for p in preds]
    verdict, label, table, plot = _render(preds, names[0], {})
    return (
        verdict,
        label,
        table,
        plot,
        _summary(preds),
        gr.update(choices=names, value=names[0]),
        preds,
    )


def pick_sample(sample: str, preds: list[Prediction]):
    return _render(preds, sample, {})


def build() -> gr.Blocks:
    card = MODEL.card
    with gr.Blocks(title="Tumour tissue-of-origin predictor") as demo:
        gr.Markdown(
            "# Tumour tissue-of-origin predictor\n"
            "Give it a tumour's RNA-seq expression profile and it predicts which of 33 TCGA "
            "cancer types it most resembles, how confident it is, and which genes drove the "
            f"call.\n\n{DISCLAIMER}"
        )
        with gr.Tab("Try an example"):
            gr.Markdown(
                "Profiles from TCGA tumours the model never saw during training: one primary "
                "tumour per cancer type from the held-out test set, plus four melanoma "
                "metastases (one easy, three where the model is unsure)."
            )
            ex_choice = gr.Dropdown(EXAMPLE_CHOICES, value=EXAMPLE_CHOICES[0], label="Example")
            ex_btn = gr.Button("Predict", variant="primary")
        with gr.Tab("Upload your own"):
            gr.Markdown(
                "CSV or TSV. First column: HGNC gene symbols (e.g. `GATA3`). One column per "
                "sample. Bulk RNA-seq values as counts, TPM, FPKM or their log all work: the "
                "model only uses the order of genes within each sample. Z-scores or fold "
                "changes do not work. Genes the model uses but your file lacks are set to the "
                "training average. Files are processed in memory and not stored."
            )
            gr.DownloadButton("Download an example input file", value=_template_file)
            up_file = gr.File(label="Expression file", file_types=[".csv", ".tsv", ".txt"])
            up_btn = gr.Button("Predict", variant="primary")
            up_summary = gr.Dataframe(label="All samples in the file", interactive=False)
            up_sample = gr.Dropdown(label="Show details for sample", choices=[])
            up_state = gr.State([])

        verdict = gr.Markdown()
        with gr.Row():
            probs = gr.Label(label="Top 5 cancer types (probability)", num_top_classes=5)
            plot = gr.BarPlot(
                x="gene",
                y="contribution",
                title="Genes that pushed the score towards the predicted type",
                sort="-y",
                height=320,
            )
        genes = gr.Dataframe(
            label=(
                f"Top {N_GENES_SHOWN} genes behind the call. Contribution = the gene's exact "
                "share of the predicted type's score (logit): its standardised within-sample "
                "rank times the model weight."
            ),
            interactive=False,
        )
        with gr.Accordion("About the model", open=False):
            gr.Markdown(
                f"- Multinomial logistic regression on {card.get('n_genes', 2000)} genes "
                f"(the most variable in training; sex-linked genes NLGN4Y, PRKY, TSIX and XIST "
                f"removed), trained on {card.get('n_train', '?')} TCGA primary tumours. Each "
                "sample is first turned into within-sample rank percentiles, so counts, TPM "
                "and log values give the same answer.\n"
                f"- Held-out test set ({card.get('n_test', '?')} tumours): accuracy "
                f"{card.get('test_accuracy', 0):.1%}, "
                f"macro-F1 {card.get('test_macro_f1', 0):.3f}.\n"
                f"- Low-confidence cut-off {MODEL.threshold:.2f}, chosen on training data only. "
                f"On the test set, {card.get('test_share_above_threshold', 0):.1%} of tumours "
                f"scored above it and those calls were "
                f"{card.get('test_accuracy_above_threshold', 0):.1%} correct; calls below it were "
                f"{card.get('test_accuracy_below_threshold', 0):.0%} correct.\n"
                f"- {card.get('metastases_n', '?')} TCGA metastases (almost all melanoma): "
                f"{card.get('metastases_accuracy', 0):.1%} correct overall.\n"
                "- Known weak spots: rectum vs colon, uterine carcinosarcoma vs endometrial, "
                "cholangiocarcinoma. Only these 33 TCGA types can be predicted, so any other "
                "tumour will be forced into one of them.\n"
                "- Code and full analysis: "
                "[github.com/prithviraj-dasgupta/tcga-tissue-of-origin]"
                "(https://github.com/prithviraj-dasgupta/tcga-tissue-of-origin)"
            )

        outputs = [verdict, probs, genes, plot]
        ex_btn.click(run_example, [ex_choice], outputs)
        up_btn.click(run_upload, [up_file], [*outputs, up_summary, up_sample, up_state])
        up_sample.input(pick_sample, [up_sample, up_state], outputs)
        demo.load(run_example, [ex_choice], outputs)
    return demo


def main() -> None:
    build().launch()


if __name__ == "__main__":
    main()
