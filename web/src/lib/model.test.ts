/**
 * The web app must give exactly the same answers as the Python package.
 * src/lib/__fixtures__/reference.json is written by scripts/export_web_model.py from the Python
 * package's own predictions on the bundled example tumours.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CoverageError, loadModel, predict, rankPct, type ModelJSON, type Prediction } from "./model";
import { parseExpression, type ExpressionTable } from "./parse";

const root = join(__dirname, "..", "..");
const model = loadModel(JSON.parse(readFileSync(join(root, "public/model.json"), "utf8")) as ModelJSON);
const examplesCsv = readFileSync(join(root, "public/examples.csv"), "utf8");
const examples = parseExpression(examplesCsv, model.genes);

interface Ref {
  sample: string;
  predicted: string;
  confidence: number;
  lowConfidence: boolean;
  genesFound: number;
  probabilities: Record<string, number>;
  topGenes: { gene: string; contribution: number; zScore: number }[];
  nWarnings: number;
}
const reference = JSON.parse(
  readFileSync(join(__dirname, "__fixtures__/reference.json"), "utf8"),
) as Record<"examples" | "unlogged" | "dropped", Ref[]>;
const dropped = new Set<string>(
  JSON.parse(readFileSync(join(__dirname, "__fixtures__/dropped_genes.json"), "utf8")),
);

const TOL = 1e-9;

function expectMatches(preds: Prediction[], refs: Ref[]) {
  expect(preds.map((p) => p.sample)).toEqual(refs.map((r) => r.sample));
  preds.forEach((p, i) => {
    const r = refs[i];
    expect(p.predicted, p.sample).toBe(r.predicted);
    expect(p.lowConfidence).toBe(r.lowConfidence);
    expect(p.genesFound).toBe(r.genesFound);
    expect(p.warnings.length).toBe(r.nWarnings);
    expect(Math.abs(p.confidence - r.confidence)).toBeLessThan(TOL);
    for (const { type, p: prob } of p.probabilities) {
      expect(Math.abs(prob - r.probabilities[type]), `${p.sample} ${type}`).toBeLessThan(TOL);
    }
    const top = p.contributions.slice(0, r.topGenes.length);
    expect(top.map((g) => g.gene)).toEqual(r.topGenes.map((g) => g.gene));
    top.forEach((g, j) => {
      expect(Math.abs(g.contribution - r.topGenes[j].contribution)).toBeLessThan(TOL);
      expect(Math.abs(g.zScore - r.topGenes[j].zScore)).toBeLessThan(TOL);
    });
  });
}

function firstSamples(t: ExpressionTable, n: number, f = (x: number) => x, keep: (g: string) => boolean = () => true) {
  const rows = t.genes.map((g, i) => [g, i] as const).filter(([g]) => keep(g));
  return {
    genes: rows.map(([g]) => g),
    samples: t.samples.slice(0, n),
    values: t.values.slice(0, n).map((v) => Float64Array.from(rows, ([, i]) => f(v[i]))),
  };
}

describe("matches the Python package", () => {
  it("on all 37 bundled example tumours", () => {
    expect(examples.samples.length).toBe(37);
    expectMatches(predict(model, examples), reference.examples);
  });

  it("on unlogged values (2^x - 1)", () => {
    expectMatches(predict(model, firstSamples(examples, 5, (x) => 2 ** x - 1)), reference.unlogged);
  });

  it("when 30% of the model genes are missing", () => {
    const t = firstSamples(examples, 5, (x) => x, (g) => !dropped.has(g));
    expectMatches(predict(model, t), reference.dropped);
  });
});

describe("rankPct", () => {
  it("averages ties and skips missing values like pandas", () => {
    const r = rankPct(Float64Array.from([3, 1, NaN, 3, 2]));
    expect(Array.from(r)).toEqual([0.875, 0.25, NaN, 0.875, 0.5]);
  });
});

describe("coverage", () => {
  it("refuses a sample with fewer than half of the model genes", () => {
    const t = firstSamples(examples, 1, (x) => x, (g) => model.genes.indexOf(g) % 3 === 0);
    expect(() => predict(model, t)).toThrow(CoverageError);
  });
});
