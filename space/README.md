---
title: Tumour Tissue-of-Origin Predictor
emoji: 🧬
colorFrom: blue
colorTo: indigo
sdk: gradio
sdk_version: 6.33.0
python_version: "3.11"
app_file: app.py
pinned: false
license: mit
short_description: Predict a tumour's TCGA cancer type from RNA-seq
---

# Tumour tissue-of-origin predictor

Predicts which of 33 TCGA cancer types a tumour's bulk RNA-seq profile most resembles, with a
confidence score, the top alternatives and the genes behind each call.

**Research demo, not a diagnostic.** Trained and tested on TCGA only.

Code, tests and the full analysis:
[github.com/prithviraj-dasgupta/tcga-tissue-of-origin](https://github.com/prithviraj-dasgupta/tcga-tissue-of-origin).
This Space is deployed automatically from that repository; edit the code there, not here.
