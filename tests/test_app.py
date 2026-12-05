import pytest

gr = pytest.importorskip("gradio")

from tissueorigin import app  # noqa: E402


def test_app_builds():
    assert isinstance(app.build(), gr.Blocks)


def test_example_run_gives_a_verdict():
    verdict, label, table, plot = app.run_example(app.EXAMPLE_CHOICES[0])
    assert "Adrenocortical carcinoma" in verdict
    assert len(label) == 5
    assert list(table.columns)[0] == "gene"
    assert len(plot) == app.N_GENES_SHOWN


def test_upload_of_a_bad_file_explains_the_problem(tmp_path):
    path = tmp_path / "bad.csv"
    path.write_text("gene,S\nTP53,high\n")
    verdict, *_ = app.run_upload(str(path))
    assert verdict.startswith("**Could not use this file.**")


def test_upload_of_several_samples(tmp_path):
    path = tmp_path / "three.csv"
    app.EXAMPLES.iloc[:, :3].to_csv(path)
    verdict, label, table, plot, summary, dropdown, preds = app.run_upload(str(path))
    assert len(summary) == 3
    assert len(preds) == 3
