"""Command line: `tissueorigin predict my_profiles.csv`."""

from __future__ import annotations

import argparse
import sys

from .io import InputError, read_expression
from .model import CoverageError, load_model


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="tissueorigin",
        description="Predict tissue of origin (33 TCGA cancer types). Research demo, not a "
        "diagnostic.",
    )
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("predict", help="Predict for every sample in a CSV/TSV file")
    p.add_argument("file", help="Genes in the first column, one column per sample")
    p.add_argument("--genes", type=int, default=5, help="Top genes to show per sample")
    args = parser.parse_args(argv)

    model = load_model()
    try:
        expr = read_expression(args.file, model.genes)
        predictions = model.predict(expr)
    except (InputError, CoverageError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    for pred in predictions:
        print(f"\n{pred.sample}: {pred.predicted_name}, confidence {pred.confidence:.2f}")
        alts = ", ".join(f"{t} {p:.2f}" for t, p in pred.top(4).iloc[1:].items())
        print(f"  Next most likely: {alts}")
        genes = ", ".join(pred.contributions["gene"].head(args.genes))
        print(f"  Genes pushing towards {pred.predicted}: {genes}")
        for w in pred.warnings:
            print(f"  WARNING: {w}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
