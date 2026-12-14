# Predicting a tumour's tissue of origin from gene expression (TCGA, 33 cancer types)

[![CI](https://github.com/prithviraj-dasgupta/tcga-tissue-of-origin/actions/workflows/ci.yml/badge.svg)](https://github.com/prithviraj-dasgupta/tcga-tissue-of-origin/actions/workflows/ci.yml)
[![Live app](https://img.shields.io/badge/live%20app-tissue--of--origin.vercel.app-3f3d99)](https://tissue-of-origin.vercel.app)

**Question:** Can a machine-learning model tell which tissue a tumour came from using only its RNA-seq profile? Which genes does it rely on, and how small can the gene panel get before accuracy drops?

About 2–5% of cancers are diagnosed as metastases whose primary site cannot be found (cancer of unknown primary, CUP). Pathologists narrow down the origin with immunohistochemistry markers such as TTF-1, CDX2, GATA3 or SOX10, and expression-based classifiers have been developed as an extra tool. In this project I train an interpretable tissue-of-origin classifier on 9,849 primary tumours from The Cancer Genome Atlas (TCGA). I then use SHAP to check whether the genes it uses are real tissue biology or shortcuts.

The repo has two parts:

- **The analysis** (`analysis/`): the scripts behind the findings below.
- **A tool** (`src/tissueorigin/`): the final model as an installable Python package with a command-line tool, tests and CI, plus a **[live web app](https://tissue-of-origin.vercel.app)** (`web/`).

> **Research demo, not a diagnostic.** The model has been trained and tested only on TCGA tumours. It has not been validated on other cohorts, sequencing protocols or clinical samples, and must not be used to make decisions about patients.

## Live app

**[Open the app: tissue-of-origin.vercel.app](https://tissue-of-origin.vercel.app)**

The app runs the model inside your browser, so uploaded files never leave your computer. Its prediction code is a TypeScript copy of the Python package, and its tests check that it gives the same probabilities as the package (to 1e-9) on every example tumour. See [`web/README.md`](web/README.md). The earlier [Gradio demo on Hugging Face Spaces](https://huggingface.co/spaces/mimo1225/tissue-of-origin) still works as a backup.

Pick an example tumour or upload your own expression file (CSV or TSV, gene symbols in the first column, one column per sample). For each sample the app shows:

- the predicted cancer type and its confidence, plus the next four most likely types
- the genes that pushed the score towards that type, with each gene's exact contribution (for a linear model these are the exact SHAP values of the score, so no approximation is needed)
- a **low-confidence warning** when the top probability is below 0.70. I chose this cut-off on training data only. On the held-out test set, 96.7% of tumours scored above it and those calls were 98.0% correct, while calls below it were right only 50% of the time.

The examples are tumours the model never saw in training: one held-out primary tumour per cancer type, plus four melanoma metastases (one easy call and three where the model is unsure and says so).

### How the tool's model differs from the analysis

The tool uses the step-4 model (2,000 genes, sex-linked genes removed), trained on the same training set, with one change. **Each sample is first converted to within-sample gene ranks.** The analysis model expects TCGA's exact log2 scale. Given the same test tumours as unlogged values instead, it changed its call for 32% of them. With ranking, counts, TPM and log values give exactly the same answer, and accuracy is unchanged (96.3% on the test set, 92.5% on metastases). This does not make the model robust to everything: pipelines that change the *order* of genes within a sample (different gene-length handling, annotation, single-cell or FFPE protocols) are untested. Details and every other design choice are in [`docs/decisions.md`](docs/decisions.md).

### Use it from Python or the command line

```bash
git clone https://github.com/prithviraj-dasgupta/tcga-tissue-of-origin.git
cd tcga-tissue-of-origin
uv sync                                           # needs https://docs.astral.sh/uv/
uv run tissueorigin predict my_samples.csv        # one block of results per sample
uv run --extra app python -m tissueorigin.app     # the web app, locally
uv run pytest                                     # tests
```

```python
from tissueorigin import load_model, read_expression

model = load_model()
expr = read_expression("my_samples.csv", model.genes)  # genes x samples
for pred in model.predict(expr):
    print(pred.sample, pred.predicted_name, round(pred.confidence, 2), pred.warnings)
    print(pred.contributions.head(10))  # top genes behind the call
```

## Key findings

1. **Expression identifies the tissue of origin very accurately.** A regularised logistic regression on 2,000 genes classifies **96.3%** of held-out tumours correctly across 33 cancer types (macro-F1 0.949; 5-fold cross-validated balanced accuracy on the training set 0.933 ± 0.006). A LightGBM gradient-boosted tree model is not better (95.5%, macro-F1 0.928).
2. **The model rediscovers the markers pathologists use.** Without being given any biology, SHAP shows the model relies on textbook lineage markers: *TG* and *TSHR* (thyroid), *ALB* (liver), *NAPSA* and *SFTPB* (lung adenocarcinoma), *NKX3-1* (prostate), *GATA3* and the uroplakins *UPK1A/UPK2* (bladder), *SOX10* (melanoma), *CDX2* (rectum), *WT1* (ovary), *GFAP* (glioblastoma), *CD19/CD79A* (lymphoma), *MPO* (AML), *POU5F1*/OCT4 (germ cell) and *STAR/CYP17A1* (adrenal cortex).
3. **SHAP also exposed a shortcut.** Among the top genes for cervical and ovarian cancer were *NLGN4Y* (Y chromosome) and *TSIX* (X-inactivation). This means the model was partly using "the patient is female" rather than tumour biology. I removed the four genes that separate male from female patients almost perfectly (*NLGN4Y, PRKY, TSIX, XIST*) and retrained the model. Accuracy was unchanged (96.3%, macro-F1 0.947), so the model does not *need* the shortcut. Still, it showed me why it is worth checking what a model is actually using.
4. **A few dozen genes get most of the way.** With only the top gene per cancer type (33 genes), accuracy is 88.2%. With 3 per type (93 genes) it is 94.0%, and with 5 per type (151 genes) it is 94.9%. Going up to 2,000 genes adds only about 1.5 percentage points.
5. **The errors are biologically sensible.** The main confusions are rectum vs colon (READ F1 0.66), uterine carcinosarcoma vs endometrial carcinoma (UCS 0.78), cholangiocarcinoma vs liver and pancreas (CHOL 0.77), and oesophageal vs stomach (ESCA 0.90). These are neighbouring or closely related tissues, and TCGA itself often merges colon and rectum.
6. **It mostly still works on metastases.** I trained the model on primary tumours only and then tested it on 371 TCGA metastases it had never seen (367 melanoma, mostly lymph node, skin and soft-tissue metastases, plus 4 others). It assigned **91.4%** to the correct origin (melanoma: 336/367, 91.6%). Many of the errors make sense. Nineteen were called sarcoma, which may reflect the soft tissue around a metastasis or melanomas that look mesenchymal. Four were called uveal melanoma, which is the same melanocyte lineage. Two were called lymphoma, possibly because the sample included surrounding lymph-node tissue. The model's confidence was also informative: the median predicted probability was 0.99 for correct calls and 0.66 for wrong ones, so low confidence flags the cases to double-check.

## Figures

**How many genes are needed?** (test set; panels are ranked using the training set only)

![Panel size vs accuracy](results/panel_size_vs_accuracy.png)

**Which genes drive each prediction** (LightGBM + SHAP; top 2 genes per cancer type, mean SHAP towards each type)

![SHAP heatmap](results/shap_top_genes_heatmap.png)

**Where the model goes wrong** (baseline logistic regression, rows sum to 1)

![Confusion matrix](results/baseline_confusion_matrix.png)

**Metastases: what the model predicted** (trained on primary tumours only; blue = correct origin, red = wrong origin)

![Metastasis predictions](results/metastasis_predictions.png)

The 20 most important genes overall are in [`results/shap_global_top20.png`](results/shap_global_top20.png).

## Data

All data are public, from the UCSC Xena TCGA Pan-Cancer Atlas hub:

- **Expression:** batch-corrected PanCan RNA-seq (EB++AdjustPANCAN), log2(normalised count + 1), 20,531 genes
- **Cancer-type labels:** TCGA Clinical Data Resource (Liu et al., 2018)

I kept primary tumours only (TCGA sample code 01, or 03 for AML) and one tumour per patient, which gives 9,849 tumours across 33 cancer types (36 to 1,095 per type). I removed genes with any missing values (never imputed) or a mean log2 expression below 1, which leaves 16,177 genes. A stratified 80/20 split gives 7,879 training and 1,970 test tumours. The test set is only used for final scoring. Raw data are not stored in this repo; `analysis/00_download_data.sh` downloads them.

## Methods

The scripts are in `analysis/`.

| Step | Script | What it does |
|---|---|---|
| 0 | `00_download_data.sh` | Downloads the expression matrix and clinical table (~330 MB) |
| 1 | `01_prepare_data.py` | Selects primary tumours, attaches cancer-type labels, filters genes, makes the train/test split |
| 2 | `02_baseline_model.py` | Picks the 2,000 most variable genes (training set only, inside the pipeline), then standardises them and fits a multinomial logistic regression (L2, C = 0.1). Reports 5-fold CV, test metrics and the confusion matrix |
| 3 | `03_lightgbm_shap.py` | LightGBM classifier on the same genes, with SHAP (TreeExplainer) on 600 random test tumours. Reports the top genes pushing tumours of each type towards that type |
| 4 | `04_sex_genes_and_minimal_panel.py` | Finds sex-linked genes (male vs female AUC > 0.9 or < 0.1 in training tumours of cancer types seen in both sexes) and removes them. Then ranks genes per cancer type by the logistic-regression coefficient and scores panels of 1–50 genes per type on the test set |
| 5 | `05_metastasis_test.py` | Trains the step-4 model on primary tumours, then predicts the origin of TCGA metastatic samples (code 06). Patients whose primary tumour was in the training set are excluded |

Gene selection, scaling and ranking only ever use the training set, so no information from the test set leaks into the model.

**The tool** (`scripts/build_model.py`) rebuilds the step-4 model with within-sample ranking, picks the low-confidence cut-off from 5-fold out-of-fold predictions on the training set, checks the model on the test set and the metastases, and writes the model and example files into `src/tissueorigin/data/`. The model is saved as plain arrays (`model.npz`) with a JSON model card, not as a pickle, so the app runs with NumPy and pandas only.

## Limitations

- **The metastasis test is almost all melanoma.** TCGA has very few metastatic samples from other cancers, and melanoma is a distinctive lineage (*SOX10*, *PMEL*). Metastases from carcinomas, especially to organs like the liver or lung where host tissue dominates, would be a harder test.
- **One cohort, one platform.** All samples are TCGA RNA-seq processed the same way. Performance on other cohorts, sequencing protocols or FFPE material is unknown.
- **Labels are TCGA projects, not pure tissues.** Some classes are biologically overlapping (COAD/READ, UCEC/UCS, LUAD/LUSC). Part of the "error" there reflects how TCGA defines its cancer types.
- **Small classes give noisy scores.** CHOL has only 7 test tumours, so its per-class score is uncertain.
- **The SHAP analysis was run before sex-linked genes were removed**, so those genes still appear in the SHAP outputs. The panel results in step 4 do not include them.
- **The panel curve uses the test set for each panel size.** It describes the trade-off and was not used to tune a final model. A fully nested design would give a slightly more conservative estimate.
- **The tool can only answer with one of the 33 TCGA types.** A tumour of any other kind, or normal tissue, will still be assigned to one of them. The low-confidence warning helps but does not catch every such case.
- **Within-sample ranking handles different units, not different pipelines.** It makes counts, TPM and log values equivalent, but data where the order of genes differs (other gene annotations, gene-length normalisation, single-cell, FFPE, microarray) have not been tested.
- Bulk RNA-seq mixes tumour, immune and stromal cells, so some marker genes may come from the surrounding tissue rather than the cancer cells.

## Next steps

- Test the classifier on an independent metastasis cohort with many primary sites (e.g. MET500)
- Merge COAD/READ and LUAD/LUSC as a sensitivity analysis
- Compare the minimal panel with published CUP classifier gene sets
- Rerun SHAP without the sex-linked genes

## Reproducing the analysis

The tool above needs only `uv`. To rerun the analysis scripts themselves:

### Requirements

- [conda](https://docs.conda.io/) or mamba (I use [Miniforge](https://github.com/conda-forge/miniforge))
- `bash` and `curl`, for the data download
- About 1 GB of free disk space (~320 MB of raw data plus a ~610 MB processed matrix)
- An internet connection for the one-time download

Tested on macOS with Apple Silicon. It should also run on Linux.

### 1. Set up the environment

```bash
git clone https://github.com/prithviraj-dasgupta/tcga-tissue-of-origin.git
cd tcga-tissue-of-origin
conda env create -f environment.yml   # or: mamba env create -f environment.yml
conda activate origin
```

This creates an environment called `origin` with Python 3.11 and pandas, numpy, scikit-learn, LightGBM, SHAP, matplotlib and seaborn, all from conda-forge.

### 2. Download the data

```bash
bash analysis/00_download_data.sh
```

This downloads the expression matrix (`expression.xena.gz`, ~316 MB) and the clinical table (`survival.tsv`) from the UCSC Xena hub into `data/raw/`. The `data/` folder is in `.gitignore`, so it is never committed.

### 3. Run the pipeline

**Run every script from the repository root.** The scripts use relative paths (`data/raw`, `data/processed`, `results`) and will fail with `FileNotFoundError` if started from somewhere else.

```bash
python analysis/01_prepare_data.py
python analysis/02_baseline_model.py
python analysis/03_lightgbm_shap.py
python analysis/04_sex_genes_and_minimal_panel.py
python analysis/05_metastasis_test.py
```

Or all at once:

```bash
for s in analysis/0[1-5]_*.py; do python "$s" || break; done
```

Each script takes a few minutes on a laptop (tested on an Apple Silicon MacBook Pro). Steps 2 and 3 use every CPU core. Random seeds are fixed, so reruns give the same numbers.

### Rerunning individual steps

Once step 1 has run, steps 2, 3 and 4 can be rerun on their own in any order. Step 5 needs a file written by step 4.

| Step | Needs | Writes |
|---|---|---|
| 01 | `data/raw/expression.xena.gz`, `data/raw/survival.tsv` | `data/processed/tumour_expression.pkl`, `data/processed/labels.csv` |
| 02 | step 01 output | `results/baseline_*` |
| 03 | step 01 output | `results/lgbm_metrics.txt`, `results/shap_*` |
| 04 | step 01 output, `data/raw/survival.tsv` | `results/sex_linked_genes_removed.txt`, `results/panel_size_vs_accuracy.*`, `results/minimal_panel_genes.csv` |
| 05 | step 01 output, **`results/sex_linked_genes_removed.txt` (step 04)**, `data/raw/*` | `results/metastasis_predictions.*` |

### Troubleshooting

- **`FileNotFoundError`**: either you are not in the repository root, or an earlier step has not been run yet (see the table above). Steps 4 and 5 expect `results/` to exist already. Steps 2 and 3 create it, and you can also run `mkdir -p results`.
- **Download interrupted or corrupted**: delete `data/raw/` and run `bash analysis/00_download_data.sh` again.
- **Rebuilding the tool's model** after the download: `uv run --extra train python scripts/build_model.py` (about a minute).
- **LightGBM import errors on macOS**: install LightGBM from conda-forge (as `environment.yml` does), not with pip, so that the OpenMP library it needs is included.

## Repository layout

```
analysis/        the analysis scripts (steps 0-5)
results/         analysis figures and tables
src/tissueorigin/  the package: model.py (prediction + explanations), io.py (reading files),
                 app.py (Gradio web app), cli.py, data/ (model, model card, example profiles)
scripts/         build_model.py (rebuilds the shipped model), deploy_space.py
space/           Hugging Face Space settings (the Space is updated by hand, see docs/decisions.md D9)
tests/           pytest suite (synthetic data + the shipped model; no download needed)
docs/decisions.md  design decisions for the tool, with reasons
```

## Outputs

- `results/baseline_metrics.txt` and `results/lgbm_metrics.txt` contain the per-class precision, recall and F1
- `results/shap_top_genes_per_type.csv` lists the top 5 SHAP genes per cancer type
- `results/sex_linked_genes_removed.txt`
- `results/panel_size_vs_accuracy.csv` and `results/minimal_panel_genes.csv` (3 genes per type)
- `results/metastasis_predictions.csv` gives the prediction and confidence for each metastasis
- Figures: `results/*.png`

## References

- Hoadley KA, et al. (2018). Cell-of-origin patterns dominate the molecular classification of 10,000 tumors from 33 types of cancer. *Cell* 173(2):291–304.
- Liu J, et al. (2018). An integrated TCGA pan-cancer clinical data resource to drive high-quality survival outcome analytics. *Cell* 173(2):400–416.
- Goldman MJ, et al. (2020). Visualizing and interpreting cancer genomics data via the Xena platform. *Nature Biotechnology* 38:675–678.
- Lundberg SM, Lee S-I (2017). A unified approach to interpreting model predictions. *NeurIPS* 30.
- Ke G, et al. (2017). LightGBM: a highly efficient gradient boosting decision tree. *NeurIPS* 30.
