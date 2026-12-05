import numpy as np
import pandas as pd
import pytest

from tissueorigin import InputError, read_expression

GENES = ["TP53", "GATA3", "ALB", "SOX10"]


def test_reads_csv_file(tmp_path):
    path = tmp_path / "x.csv"
    pd.DataFrame({"s1": [1.0, 2, 3, 4], "s2": [4.0, 3, 2, 1]}, index=GENES).to_csv(path)
    df = read_expression(path, GENES)
    assert list(df.columns) == ["s1", "s2"]
    assert df.loc["ALB", "s1"] == 3


def test_reads_pasted_tsv_text():
    text = "gene\tS\nTP53\t1.5\nGATA3\t2\nALB\t0\n"
    df = read_expression(text, GENES)
    assert df.loc["GATA3", "S"] == 2


def test_flips_samples_by_genes_tables():
    text = "sample," + ",".join(GENES) + "\nA,1,2,3,4\nB,4,3,2,1\n"
    df = read_expression(text, GENES)
    assert list(df.index) == GENES
    assert list(df.columns) == ["A", "B"]


def test_duplicate_genes_are_averaged_and_names_stripped():
    text = "gene,S\nTP53 ,1\nTP53,3\nALB,5\n"
    df = read_expression(text, GENES)
    assert df.loc["TP53", "S"] == 2
    assert df.shape == (2, 1)


def test_non_numeric_values_rejected():
    with pytest.raises(InputError, match="not numbers"):
        read_expression("gene,S\nTP53,high\nALB,1\n", GENES)


def test_mostly_negative_values_rejected():
    z = np.array([-1.2, 0.5, -0.3, -2.0])
    text = "gene,S\n" + "\n".join(f"{g},{v}" for g, v in zip(GENES, z, strict=True))
    with pytest.raises(InputError, match="negative"):
        read_expression(text, GENES)


def test_single_column_rejected():
    with pytest.raises(InputError):
        read_expression("TP53\nALB\nGATA3\n", GENES)


def test_missing_file(tmp_path):
    with pytest.raises(InputError, match="not found"):
        read_expression(tmp_path / "nope.csv", GENES)
