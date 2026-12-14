import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadModel, predict, type ModelJSON } from "./model";
import { parseExpression } from "./parse";
import { LAY_NAME, MARKERS, ORGAN_OF, organProbabilities, plainSummary } from "./plain";

const root = join(__dirname, "..", "..");
const model = loadModel(JSON.parse(readFileSync(join(root, "public/model.json"), "utf8")) as ModelJSON);
const table = parseExpression(readFileSync(join(root, "public/examples.csv"), "utf8"), model.genes);
const preds = predict(model, table);
const bySample = Object.fromEntries(preds.map((p) => [p.sample, p]));

describe("plain-English layer", () => {
  it("has a name and an organ for every cancer type", () => {
    for (const c of model.classes) {
      expect(LAY_NAME[c], c).toBeTruthy();
      expect(ORGAN_OF[c], c).toBeTruthy();
    }
  });

  it("only lists marker genes the model uses", () => {
    for (const gene of Object.keys(MARKERS)) expect(model.genes, gene).toContain(gene);
  });

  it("organ probabilities add up to 1", () => {
    const total = [...organProbabilities(preds[0]).values()].reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 9);
  });

  it("names the markers behind a thyroid call", () => {
    const s = plainSummary(model, bySample["TCGA-DJ-A1QM-01"]);
    expect(s).toMatch(/^This sample looks most like thyroid cancer\. The model is very confident/);
    expect(s).toMatch(/TSHR and TG are markers/);
  });

  it("says when it is unsure and lists candidates", () => {
    const s = plainSummary(model, bySample["TCGA-EE-A2M5-06"]);
    expect(s).toMatch(/^The model is unsure about this sample\. Its best guesses are lung adenocarcinoma/);
  });
});
