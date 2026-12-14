# Tissue of Origin: web app

The website for the tissue-of-origin classifier in this repository. Upload a tumour RNA-seq
profile (or pick a held-out TCGA tumour) and see which of 33 TCGA cancer types it most
resembles, how confident the model is, and the genes behind the call.

> **Research use only.** Trained and tested only on TCGA tumours. Not a diagnostic.

## What it shows

- A plain-English summary of each call, including when the model is unsure.
- A body map with the likely site of origin highlighted.
- All 33 cancer types shaded by probability, and the top five candidates.
- The genes behind the call, with their full names. Genes that pathologists already use as
  markers for that cancer (for example TG for thyroid or SOX10 for melanoma) are labelled.
- Shareable links to examples, such as `/?example=thca`, `/?example=met4` or `/?example=all`.

## How it works

The shipped model is a multinomial logistic regression on within-sample rank percentiles
(see `../src/tissueorigin/model.py`). That is small and simple enough to run in the browser, so
this app has no Python server: the weights are exported to `public/model.json` and
`src/lib/model.ts` repeats the same four steps (rank, standardise, score, softmax) in
TypeScript. Uploaded files are read in the browser and never sent anywhere.

| File | What it does |
| --- | --- |
| `scripts/export_web_model.py` | Writes `public/model.json`, the example tumours, and reference predictions from the Python package |
| `src/lib/parse.ts` | Reads CSV/TSV uploads (same rules as `tissueorigin/io.py`) |
| `src/lib/model.ts` | Runs the model and explains each call gene by gene |
| `src/lib/plain.ts` | Plain-English layer: everyday cancer names, the organ for the body map, known marker genes and the one-paragraph summary |
| `scripts/build_gene_names.py` | Writes `public/gene_names.json` (full HGNC gene names shown next to each gene) |
| `src/lib/*.test.ts` | Tests, including that the TypeScript predictions match the Python package to 1e-9 on all 37 example tumours, on unlogged values, and with 30% of genes missing |
| `src/components/` | The interface |

## Run it locally

Needs Node.js 22 or later.

```bash
cd web
npm install
npm test        # unit tests + Python parity tests
npm run dev     # then open http://localhost:3000
```

## After retraining the model

Re-export the weights and the reference predictions from the repository root, then rerun the
tests:

```bash
uv run python web/scripts/export_web_model.py
cd web && npm test
```

## Built with

Next.js, React, Tailwind CSS and Vitest. Hosted on Vercel. Written with AI coding assistance.
