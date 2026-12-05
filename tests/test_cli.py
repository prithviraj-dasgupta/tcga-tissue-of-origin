from tissueorigin import load_examples
from tissueorigin.cli import main


def test_cli_predicts_from_a_file(tmp_path, capsys):
    expr, info = load_examples()
    path = tmp_path / "two.csv"
    expr.iloc[:, :2].to_csv(path)
    assert main(["predict", str(path)]) == 0
    out = capsys.readouterr().out
    assert "Adrenocortical carcinoma (ACC)" in out
    assert "confidence" in out


def test_cli_reports_bad_input(tmp_path, capsys):
    path = tmp_path / "bad.csv"
    path.write_text("gene,S\nNOTAGENE,1\nALSONOT,2\n")
    assert main(["predict", str(path)]) == 1
    assert "Error" in capsys.readouterr().err
