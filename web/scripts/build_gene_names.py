"""Write public/gene_names.json: the full HGNC name of each model gene, shown in the web app.

Run from the repository root (needs internet):

    uv run python web/scripts/build_gene_names.py

TCGA uses some older gene symbols, so a symbol that is not current is looked up among HGNC's
previous symbols and then its aliases. Genes with no match (mostly LOC... entries) are left out.
"""

from __future__ import annotations

import csv
import io
import json
import urllib.request
from pathlib import Path

HGNC = "https://storage.googleapis.com/public-download-files/hgnc/tsv/tsv/hgnc_complete_set.txt"
WEB = Path(__file__).resolve().parents[1]


def main() -> None:
    genes = json.loads((WEB / "public" / "model.json").read_text())["genes"]
    with urllib.request.urlopen(HGNC) as response:
        text = response.read().decode("utf-8")
    current, previous, alias = {}, {}, {}
    for row in csv.DictReader(io.StringIO(text), delimiter="\t"):
        current[row["symbol"]] = row["name"]
        for column, table in (("prev_symbol", previous), ("alias_symbol", alias)):
            for symbol in row[column].strip('"').split("|"):
                if symbol:
                    table.setdefault(symbol, row["name"])
    names = {}
    for gene in genes:
        name = current.get(gene) or previous.get(gene) or alias.get(gene)
        if name:
            names[gene] = name
    (WEB / "public" / "gene_names.json").write_text(json.dumps(names, separators=(",", ":")))
    print(f"Named {len(names)} of {len(genes)} model genes.")


if __name__ == "__main__":
    main()
