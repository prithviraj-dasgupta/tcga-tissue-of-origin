/**
 * The tissue-of-origin model, run entirely in the browser.
 *
 * A line-for-line port of tissueorigin/model.py:
 *   r      = rank percentile of each gene within its own sample (over the model's genes)
 *   z      = (r - mean) / scale            per gene, using training-set mean and SD
 *   logit  = z . coef[k] + intercept[k]    one score per cancer type
 *   proba  = softmax(logit)
 * Because the model is linear, gene g's contribution to type k is exactly z_g * coef[k][g].
 */

import type { ExpressionTable } from "./parse";

export const MIN_COVERAGE = 0.5;
export const WARN_COVERAGE = 0.9;

export class CoverageError extends Error {
  name = "CoverageError";
}

export interface ModelCard {
  test_accuracy: number;
  test_macro_f1: number;
  low_confidence_threshold: number;
  test_accuracy_below_threshold?: number;
  [key: string]: unknown;
}

export interface ModelJSON {
  version: string;
  genes: string[];
  classes: string[];
  classNames: Record<string, string>;
  mean: number[];
  scale: number[];
  intercept: number[];
  coef: number[][];
  card: ModelCard;
}

export interface Model {
  genes: string[];
  classes: string[];
  classNames: Record<string, string>;
  mean: Float64Array;
  scale: Float64Array;
  intercept: Float64Array;
  coef: Float64Array[];
  card: ModelCard;
  threshold: number;
}

export interface GeneContribution {
  gene: string;
  expression: number;
  rankPct: number;
  zScore: number;
  contribution: number;
}

export interface Prediction {
  sample: string;
  predicted: string;
  confidence: number;
  lowConfidence: boolean;
  /** every cancer type, sorted high to low */
  probabilities: { type: string; p: number }[];
  /** every model gene, sorted by contribution to the predicted type, high to low */
  contributions: GeneContribution[];
  genesFound: number;
  genesTotal: number;
  warnings: string[];
}

/** The weights are stored as float32 in model.npz; Math.fround restores those exact values. */
export function loadModel(json: ModelJSON): Model {
  const f = (a: number[]) => Float64Array.from(a, Math.fround);
  const n = json.genes.length;
  if (json.mean.length !== n || json.scale.length !== n || json.coef.some((r) => r.length !== n))
    throw new Error("Model arrays disagree on the number of genes");
  if (json.intercept.length !== json.classes.length || json.coef.length !== json.classes.length)
    throw new Error("Model arrays disagree on the number of classes");
  return {
    genes: json.genes,
    classes: json.classes,
    classNames: json.classNames,
    mean: f(json.mean),
    scale: f(json.scale),
    intercept: f(json.intercept),
    coef: json.coef.map(f),
    card: json.card,
    threshold: Number(json.card.low_confidence_threshold ?? 0.7),
  };
}

/** Rank percentiles with ties averaged, ignoring NaN (pandas rank(pct=True)). */
export function rankPct(x: Float64Array): Float64Array {
  const idx: number[] = [];
  for (let i = 0; i < x.length; i++) if (!Number.isNaN(x[i])) idx.push(i);
  idx.sort((a, b) => x[a] - x[b]);
  const out = new Float64Array(x.length).fill(NaN);
  const n = idx.length;
  for (let i = 0; i < n; ) {
    let j = i;
    while (j + 1 < n && x[idx[j + 1]] === x[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[idx[k]] = avg / n;
    i = j + 1;
  }
  return out;
}

export function fullName(model: Model, code: string): string {
  return model.classNames[code] ?? code;
}

export function predict(model: Model, table: ExpressionTable): Prediction[] {
  const rowOf = new Map(table.genes.map((g, i) => [g, i]));
  const G = model.genes.length;
  const results: Prediction[] = [];

  table.samples.forEach((sample, s) => {
    const col = table.values[s];
    // align to the model genes
    const aligned = Float64Array.from(model.genes, (g) => {
      const i = rowOf.get(g);
      return i === undefined ? NaN : col[i];
    });
    let found = 0;
    for (const v of aligned) if (!Number.isNaN(v)) found++;
    const coverage = found / G;
    if (coverage < MIN_COVERAGE) {
      throw new CoverageError(
        `Sample '${sample}' has only ${found} of the ${G} genes the model uses ` +
          `(${Math.round(coverage * 100)}%). At least ${MIN_COVERAGE * 100}% are needed. Check ` +
          "that the first column holds HGNC gene symbols (for example TP53, GATA3).",
      );
    }
    const r = rankPct(aligned);
    const z = Float64Array.from(r, (v, g) =>
      Number.isNaN(v) ? 0 : (v - model.mean[g]) / model.scale[g],
    );

    const logits = model.classes.map((_, k) => {
      let sum = 0;
      const w = model.coef[k];
      for (let g = 0; g < G; g++) sum += z[g] * w[g];
      return sum + model.intercept[k];
    });
    const max = Math.max(...logits);
    const exps = logits.map((l) => Math.exp(l - max));
    const total = exps.reduce((a, b) => a + b, 0);
    const probabilities = model.classes
      .map((type, k) => ({ type, p: exps[k] / total }))
      .sort((a, b) => b.p - a.p);

    const { type: predicted, p: confidence } = probabilities[0];
    const k = model.classes.indexOf(predicted);
    const contributions = model.genes
      .map((gene, g) => ({
        gene,
        expression: aligned[g],
        rankPct: r[g],
        zScore: z[g],
        contribution: z[g] * model.coef[k][g],
      }))
      .sort((a, b) => b.contribution - a.contribution);

    const warnings: string[] = [];
    const lowConfidence = confidence < model.threshold;
    if (lowConfidence) {
      const below = model.card.test_accuracy_below_threshold;
      const evidence =
        below !== undefined
          ? ` On held-out TCGA tumours, calls below this cut-off were right only ${Math.round(below * 100)}% of the time.`
          : "";
      warnings.push(
        `Low confidence (${confidence.toFixed(2)}, below the ${model.threshold.toFixed(2)} cut-off).` +
          `${evidence} Treat the top few types as candidates, not an answer.`,
      );
    }
    if (coverage < WARN_COVERAGE) {
      warnings.push(
        `Only ${found} of ${G} model genes were found (${Math.round(coverage * 100)}%). Missing ` +
          "genes were set to the training average, which makes the call less reliable.",
      );
    }

    results.push({
      sample,
      predicted,
      confidence,
      lowConfidence,
      probabilities,
      contributions,
      genesFound: found,
      genesTotal: G,
      warnings,
    });
  });
  return results;
}

/** One row per sample, for the "Download results" button. */
export function resultsToCsv(model: Model, preds: Prediction[]): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [
    "sample,predicted,predicted_name,confidence,low_confidence,second,second_confidence,third,third_confidence,genes_found,top_genes",
  ];
  for (const p of preds) {
    const [, b, c] = p.probabilities;
    lines.push(
      [
        esc(p.sample),
        p.predicted,
        esc(fullName(model, p.predicted)),
        p.confidence.toFixed(4),
        p.lowConfidence ? "yes" : "no",
        b?.type ?? "",
        b ? b.p.toFixed(4) : "",
        c?.type ?? "",
        c ? c.p.toFixed(4) : "",
        `${p.genesFound}/${p.genesTotal}`,
        esc(p.contributions.slice(0, 5).map((g) => g.gene).join(" ")),
      ].join(","),
    );
  }
  return lines.join("\n") + "\n";
}
