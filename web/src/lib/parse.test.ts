import { describe, expect, it } from "vitest";
import { InputError, parseExpression, splitRows } from "./parse";

const GENES = ["TP53", "GATA3", "ALB", "TG"];

describe("parseExpression", () => {
  it("reads a genes x samples CSV", () => {
    const t = parseExpression("gene,s1,s2\nTP53,1,2\nGATA3,3,4\n", GENES);
    expect(t.genes).toEqual(["TP53", "GATA3"]);
    expect(t.samples).toEqual(["s1", "s2"]);
    expect(Array.from(t.values[1])).toEqual([2, 4]);
  });

  it("reads tab-separated text with Windows line endings and a byte-order mark", () => {
    const t = parseExpression("﻿gene\ts1\r\nTP53\t5\r\nALB\t7\r\n", GENES);
    expect(Array.from(t.values[0])).toEqual([5, 7]);
  });

  it("flips a samples x genes table", () => {
    const t = parseExpression("sample,TP53,GATA3,ALB\nA,1,2,3\nB,4,5,6\n", GENES);
    expect(t.samples).toEqual(["A", "B"]);
    expect(t.genes).toEqual(["TP53", "GATA3", "ALB"]);
    expect(Array.from(t.values[1])).toEqual([4, 5, 6]);
  });

  it("averages duplicate gene symbols and treats NA as missing", () => {
    const t = parseExpression("gene,s1\nTP53,2\nTP53,4\nTG,NA\n", GENES);
    expect(t.genes).toEqual(["TP53", "TG"]);
    expect(t.values[0][0]).toBe(3);
    expect(Number.isNaN(t.values[0][1])).toBe(true);
  });

  it("refuses text in a sample column", () => {
    expect(() => parseExpression("gene,s1\nTP53,high\n", GENES)).toThrow(InputError);
  });

  it("refuses z-scored data", () => {
    expect(() => parseExpression("gene,s1\nTP53,-1\nGATA3,-2\nALB,1\n", GENES)).toThrow(/negative/);
  });

  it("refuses a single-column file", () => {
    expect(() => parseExpression("TP53\nGATA3\n", GENES)).toThrow(InputError);
  });
});

describe("splitRows", () => {
  it("handles quoted fields with commas and quotes", () => {
    expect(splitRows('a,"b,c","d""e"\n', ",")).toEqual([["a", "b,c", 'd"e']]);
  });
});
