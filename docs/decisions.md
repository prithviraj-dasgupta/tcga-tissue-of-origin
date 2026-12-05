# Decisions

Method and engineering decisions for turning the tissue-of-origin analysis into an installable
package and a live web demo, with the reason for each. The original analysis (scripts in
`analysis/`) is unchanged; its decisions are described in the README.

## 2026-12-04: Package and web demo

### D1. Ship the logistic regression, not LightGBM
- The analysis compared a multinomial logistic regression (96.3% test accuracy) with LightGBM
  (95.5%). The simpler model is at least as accurate.
- A linear model can be stored as a few plain arrays (about 270 KB) and run with NumPy alone,
  so the demo starts fast on a free Hugging Face Space and needs no scikit-learn at run time.
- Its explanations are exact: for a linear model, each gene's contribution to a cancer type's
  score (logit) is its standardised value times the model weight. These equal the SHAP values
  of the logit with the training-set mean as background, so the app needs no SHAP library and no
  approximation. The LightGBM + SHAP analysis stays in `analysis/03_lightgbm_shap.py`.
- *Where:* `src/tissueorigin/model.py`.

### D2. Use the version without sex-linked genes
- `analysis/04` found that four genes (NLGN4Y, PRKY, TSIX, XIST) let the model partly use the
  patient's sex as a shortcut. Removing them did not change accuracy, so the shipped model
  leaves them out.
- *Where:* `scripts/build_model.py`.

### D3. Rank-normalise each sample before the model (new for the tool)
- **Problem.** The analysis model was trained on TCGA's log2(normalised count + 1) values. A
  user's file may hold raw counts, TPM or a different log base. When I fed the original model
  the same held-out test tumours on other scales, it changed its call for **32%** of tumours
  given unlogged values and **45%** given values x 1000 then log2(x + 1), some with high
  confidence (an adrenocortical example was called testicular germ cell at 0.99). A tool
  that is silently wrong when the units differ is not usable.
- **Fix.** Before the model, each sample is turned into within-sample rank percentiles over the
  2,000 model genes. Any transform that keeps the order of genes within a sample (log, scaling,
  counts vs normalised counts) then gives exactly the same input, so exactly the same answer.
  This holds by construction, and `scripts/build_model.py` and the tests confirm it.
- **Cost.** None measurable: test accuracy 96.3% (macro-F1 0.946) vs 96.3% (0.947) for the
  analysis model; TCGA metastases 92.5% vs 91.4%.
- **What it does not fix.** Differences that change the order of genes within a sample are not
  removed: TPM vs RSEM gene-length handling, different gene annotations, 3'-tag or single-cell
  protocols, FFPE degradation, microarrays. Performance on data from other pipelines is
  untested (README limitations).
- The `analysis/` scripts and their README numbers use the original, non-ranked model.
- *Where:* `TissueOriginModel.standardise`, `scripts/build_model.py`.

### D4. Train the shipped model on the training split only
- The model in the package is fitted on the same 7,879 training tumours as the analysis, not on
  all 9,849. The held-out test numbers in the README and in the app therefore describe exactly
  the model people use, and the example profiles in the app come from tumours it never saw.
- *Where:* `scripts/build_model.py`.

### D5. Low-confidence warning at 0.70, chosen without the test set
- The metastasis test showed that confidence separates right from wrong calls (median 0.99 vs
  0.66). The cut-off is the lowest value (on a 0.05 grid) where 5-fold out-of-fold predictions
  on the **training** set are at least 97% correct. That gave 0.70.
- On the test set: 96.6% of tumours score at or above 0.70 and those calls are 98.0% correct;
  calls below 0.70 are 50% correct. On metastases: 95.4% vs 45.5%.
- Below the cut-off the app shows a warning and tells the user to treat the top few types as
  candidates.
- *Where:* `scripts/build_model.py` (choice), `model_card.json` (stored), `model.py` (warning).

### D6. Missing genes: fill with the training average, refuse below 50% coverage
- A user's file may not contain all 2,000 model genes (different annotation versions). Missing
  genes are set to z = 0, the training-set average, so they add nothing to any score. Ranks are
  taken over the genes that are present.
- Below 90% of model genes the app warns; below 50% it refuses, because the call would be driven
  by too few genes. This is a tool-level choice; the analysis itself never imputes.
- *Where:* `TissueOriginModel.predict`.

### D7. Input checks
- Accept CSV or TSV, genes x samples or samples x genes (orientation is detected from which
  axis matches the model's gene symbols). Duplicate gene symbols are averaged.
- Refuse non-numeric values, and tables where more than a quarter of values are negative,
  which means z-scores or fold changes rather than expression levels. TCGA itself has about 1%
  slightly negative values after batch correction, so a small share is allowed.
- *Where:* `src/tissueorigin/io.py`.

### D8. No pickle, no patient data beyond small examples
- The model is saved as `model.npz` (loaded with `allow_pickle=False`) plus a JSON model card,
  so it does not depend on the scikit-learn version and loading it cannot run code.
- Only 37 example profiles (one held-out primary tumour per cancer type, plus four melanoma
  metastases) are shipped, restricted to the 2,000 model genes. TCGA expression data are open
  access. The full matrix is never committed; `analysis/00_download_data.sh` downloads it.
- *Where:* `src/tissueorigin/data/`.

### D9. Engineering standards and deployment
- Same standards as `melanoma-scrnaseq` and `cancer-fingerprints`: `uv` with a lock file, src
  layout, Python 3.11+, `ruff` lint and format, `pytest`, GitHub Actions CI on 3.11 and 3.12.
- Tests use a small synthetic dataset (checks that the NumPy model matches scikit-learn exactly,
  that contributions add up to the score, scale invariance, coverage rules) plus the real shipped
  model and examples (shape, every primary example correct, textbook markers such as TG, SOX10
  and NKX3-1 among the top genes, wrong metastasis calls flagged as low confidence). CI needs no
  TCGA download.
- After tests pass on `main`, CI can copy `space/` and the package to the Hugging Face Space with
  `scripts/deploy_space.py`, using an `HF_TOKEN` repository secret; the job skips itself when no
  secret is set. On 2026-12-05 Hugging Face rejected every token from the new account, so the
  first deploy was a manual upload of the folder that `python scripts/deploy_space.py` builds
  (`space_build/`). Either way the Space holds only files built from this repo, so GitHub stays
  the single source of truth.
- *Where:* `pyproject.toml`, `.github/workflows/ci.yml`, `scripts/deploy_space.py`, `space/`.
