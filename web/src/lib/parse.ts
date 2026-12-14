/**
 * Read an uploaded CSV/TSV into a genes x samples table.
 *
 * Mirrors tissueorigin/io.py in the Python package: first column = gene symbols, one column per
 * sample, tab or comma separated, flipped automatically if samples are rows, duplicate gene
 * symbols averaged, and tables that look like z-scores (more than 25% negative) refused.
 */

export class InputError extends Error {
  name = "InputError";
}

export interface ExpressionTable {
  genes: string[];
  samples: string[];
  /** values[s][g]: expression of genes[g] in samples[s]; NaN = missing */
  values: Float64Array[];
}

const MAX_NEGATIVE_FRACTION = 0.25;

// pandas.read_csv's default missing-value markers
const NA_VALUES = new Set([
  "", "#N/A", "#N/A N/A", "#NA", "-1.#IND", "-1.#QNAN", "-NaN", "-nan", "1.#IND", "1.#QNAN",
  "<NA>", "N/A", "NA", "NULL", "NaN", "None", "n/a", "nan", "null",
]);
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$|^[+-]?(inf|Inf|INF|infinity|Infinity)$/;

/** Split delimited text into rows of fields, honouring double-quoted fields. */
export function splitRows(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== "") rows.push(row);
  return rows;
}

function toNumber(raw: string, column: string): number {
  const s = raw.trim();
  if (NA_VALUES.has(s) || NA_VALUES.has(raw)) return NaN;
  if (!NUMBER.test(s)) {
    throw new InputError(
      `Sample column '${column}' contains values that are not numbers. Every column after the ` +
        "gene column must hold expression values.",
    );
  }
  const lower = s.toLowerCase();
  if (lower.includes("inf")) return lower.startsWith("-") ? -Infinity : Infinity;
  return Number(s);
}

function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const k = seen.get(n) ?? 0;
    seen.set(n, k + 1);
    return k === 0 ? n : `${n}.${k}`;
  });
}

export function parseExpression(text: string, modelGenes: Iterable<string>): ExpressionTable {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.trimStart().split(/\r?\n/)[0] ?? "";
  const sep = firstLine.includes("\t") ? "\t" : ",";
  const rows = splitRows(clean, sep);
  if (rows.length < 2 || rows[0].length < 2) {
    throw new InputError(
      "The table needs at least two columns: gene symbols in the first column and one " +
        "column of expression values per sample.",
    );
  }
  const header = rows[0];
  let rowNames = rows.slice(1).map((r) => r[0].trim());
  let colNames = uniqueNames(header.slice(1).map((c) => c.trim()));
  let cells = rows.slice(1).map((r, i) => {
    if (r.length > header.length) {
      throw new InputError(
        `Line ${i + 2} has ${r.length} fields but the header has ${header.length}. ` +
          "Check that every row uses the same separator.",
      );
    }
    return header.slice(1).map((_, j) => r[j + 1] ?? "");
  });

  // Orientation: if more model genes are in the header than in the first column, flip.
  const genes = new Set(modelGenes);
  const inRows = rowNames.filter((g) => genes.has(g)).length;
  const inCols = colNames.filter((g) => genes.has(g)).length;
  if (inCols > inRows) {
    cells = colNames.map((_, j) => cells.map((r) => r[j]));
    [rowNames, colNames] = [colNames, rowNames];
  }

  // Convert to numbers, one array per sample.
  const values = colNames.map((col, j) => Float64Array.from(cells, (r) => toNumber(r[j], col)));

  // Duplicate gene symbols: average them, ignoring missing values (pandas groupby().mean()).
  const order: string[] = [];
  const index = new Map<string, number[]>();
  rowNames.forEach((g, i) => {
    if (!index.has(g)) {
      index.set(g, []);
      order.push(g);
    }
    index.get(g)!.push(i);
  });
  let merged = values;
  if (order.length !== rowNames.length) {
    merged = values.map((v) =>
      Float64Array.from(order, (g) => {
        let sum = 0;
        let n = 0;
        for (const i of index.get(g)!) {
          if (!Number.isNaN(v[i])) {
            sum += v[i];
            n++;
          }
        }
        return n ? sum / n : NaN;
      }),
    );
  }

  let negative = 0;
  let present = 0;
  for (const v of merged) {
    for (const x of v) {
      if (Number.isNaN(x)) continue;
      present++;
      if (x < 0) negative++;
    }
  }
  if (present > 0 && negative / present > MAX_NEGATIVE_FRACTION) {
    throw new InputError(
      "More than a quarter of the values are negative, which suggests z-scores or log fold " +
        "changes. The model needs per-sample expression levels: counts, TPM, FPKM or their " +
        "log are all fine.",
    );
  }

  return { genes: order, samples: colNames, values: merged };
}
