"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CoverageError,
  fullName,
  loadModel,
  predict,
  resultsToCsv,
  type Model,
  type ModelJSON,
  type Prediction,
} from "@/lib/model";
import { InputError, parseExpression, type ExpressionTable } from "@/lib/parse";
import Result, { pct } from "./Result";

interface ExampleInfo {
  sample: string;
  true_type: string;
  sample_kind: string;
}

interface Run {
  source: string;
  predictions: Prediction[];
  known: Record<string, string>;
}

function subset(t: ExpressionTable, samples: string[]): ExpressionTable {
  const idx = samples.map((s) => t.samples.indexOf(s));
  return { genes: t.genes, samples, values: idx.map((i) => t.values[i]) };
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Workbench() {
  const [model, setModel] = useState<Model | null>(null);
  const [geneNames, setGeneNames] = useState<Record<string, string>>({});
  const [info, setInfo] = useState<ExampleInfo[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const examples = useRef<ExpressionTable | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([fetch("/model.json"), fetch("/examples_info.json")])
      .then(async ([m, i]) => {
        if (!m.ok || !i.ok) throw new Error("download failed");
        setModel(loadModel((await m.json()) as ModelJSON));
        setInfo((await i.json()) as ExampleInfo[]);
      })
      .catch(() => setLoadError("The model could not be loaded. Refresh the page to try again."));
    fetch("/gene_names.json")
      .then((r) => (r.ok ? r.json() : {}))
      .then(setGeneNames)
      .catch(() => {});
  }, []);

  const getExamples = useCallback(async (m: Model) => {
    if (!examples.current) {
      const text = await (await fetch("/examples.csv")).text();
      examples.current = parseExpression(text, m.genes);
    }
    return examples.current;
  }, []);

  const show = useCallback((next: Run) => {
    setRun(next);
    setSelected(0);
    setError(null);
    // On narrow screens the result is below the input: bring it into view.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "start" }));
    }
  }, []);

  const runExamples = useCallback(
    async (rows: ExampleInfo[], key: string, shareKey?: string) => {
      if (!model) return;
      setBusy(true);
      setActive(key);
      const url = new URL(window.location.href);
      if (shareKey) url.searchParams.set("example", shareKey);
      else url.searchParams.delete("example");
      window.history.replaceState(null, "", url);
      try {
        const table = subset(
          await getExamples(model),
          rows.map((r) => r.sample),
        );
        show({
          source:
            rows.length === 1
              ? `TCGA tumour ${rows[0].sample}`
              : `${rows.length} TCGA example tumours`,
          predictions: predict(model, table),
          known: Object.fromEntries(rows.map((r) => [r.sample, r.true_type])),
        });
      } catch {
        setError("The example tumours could not be loaded. Refresh the page to try again.");
      } finally {
        setBusy(false);
      }
    },
    [model, getExamples, show],
  );

  const runFile = useCallback(
    async (file: File) => {
      if (!model) return;
      setBusy(true);
      setActive(null);
      const url = new URL(window.location.href);
      url.searchParams.delete("example");
      window.history.replaceState(null, "", url);
      try {
        const table = parseExpression(await file.text(), model.genes);
        show({ source: file.name, predictions: predict(model, table), known: {} });
      } catch (e) {
        setRun(null);
        setError(
          e instanceof InputError || e instanceof CoverageError
            ? e.message
            : `Could not read ${file.name}. Save it as a .csv or .tsv text file and try again.`,
        );
      } finally {
        setBusy(false);
      }
    },
    [model, show],
  );

  // Shareable links: ?example=brca, ?example=met2 or ?example=all run that example on arrival.
  const handledLink = useRef(false);
  useEffect(() => {
    if (!model || info.length === 0 || handledLink.current) return;
    handledLink.current = true;
    const key = new URLSearchParams(window.location.search).get("example")?.toLowerCase();
    if (!key) return;
    // Run after this render, not inside the effect body.
    void Promise.resolve().then(() => {
      const metRows = info.filter((r) => r.sample_kind.startsWith("metastasis"));
      const met = /^met([1-9])$/.exec(key);
      if (key === "all") runExamples(info, "all", "all");
      else if (met && metRows[Number(met[1]) - 1]) {
        const r = metRows[Number(met[1]) - 1];
        runExamples([r], r.sample, key);
      } else {
        const r = info.find(
          (x) => !x.sample_kind.startsWith("metastasis") && x.true_type.toLowerCase() === key,
        );
        if (r) runExamples([r], r.sample, key);
      }
    });
  }, [model, info, runExamples]);

  const [copied, setCopied] = useState(false);
  const copyLink = useCallback(() => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, []);

  const downloadTemplate = useCallback(async () => {
    if (!model) return;
    const t = await getExamples(model);
    const lines = [`gene,${t.samples[0]}`, ...t.genes.map((g, i) => `${g},${t.values[0][i]}`)];
    download("tissue-of-origin-template.csv", lines.join("\n") + "\n");
  }, [model, getExamples]);

  const primaries = info.filter((r) => !r.sample_kind.startsWith("metastasis"));
  const mets = info.filter((r) => r.sample_kind.startsWith("metastasis"));
  const ready = model !== null;

  return (
    <div className="grid overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_0_var(--line),0_24px_48px_-32px_rgba(63,61,153,0.35)] lg:grid-cols-[22rem_1fr]">
      <div className="space-y-8 border-b border-line p-6 lg:border-r lg:border-b-0">
        <div>
          <h2 className="font-bold">Try a TCGA tumour</h2>
          <p className="mt-1 text-sm text-muted">
            One held-out tumour per cancer type. The model never saw them in training.
          </p>
          <div className="mt-4 grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-4">
            {primaries.map((r) => (
              <ExampleButton
                key={r.sample}
                label={r.true_type}
                title={`${model ? fullName(model, r.true_type) : r.true_type}: ${r.sample}`}
                active={active === r.sample}
                disabled={!ready || busy}
                onClick={() => runExamples([r], r.sample, r.true_type.toLowerCase())}
              />
            ))}
          </div>
          {mets.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-bold">Melanoma metastases</h3>
              <p className="mt-1 text-sm text-muted">Harder cases. Some of these fool the model.</p>
              <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-4">
                {mets.map((r, i) => (
                  <ExampleButton
                    key={r.sample}
                    label={`Met ${i + 1}`}
                    title={`Skin cutaneous melanoma metastasis: ${r.sample}`}
                    active={active === r.sample}
                    disabled={!ready || busy}
                    onClick={() => runExamples([r], r.sample, `met${i + 1}`)}
                  />
                ))}
              </div>
            </>
          )}
          <button
            type="button"
            disabled={!ready || busy || info.length === 0}
            onClick={() => runExamples(info, "all", "all")}
            className="mt-4 w-full rounded-lg border border-haem px-3 py-2 text-sm font-bold text-haem transition-colors hover:bg-haem-soft disabled:opacity-40"
          >
            Run all {info.length || 37} examples
          </button>
        </div>

        <div>
          <h2 className="font-bold">Or use your own data</h2>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f) runFile(f);
            }}
            className={`mt-3 rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
              dragging ? "border-eosin bg-eosin-soft" : "border-line"
            }`}
          >
            <p className="text-sm text-muted">Drop a .csv or .tsv file here</p>
            <button
              type="button"
              disabled={!ready || busy}
              onClick={() => fileInput.current?.click()}
              className="mt-3 rounded-lg bg-haem px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#33317f] disabled:opacity-40"
            >
              Choose a file
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) runFile(f);
                e.target.value = "";
              }}
            />
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Gene symbols in the first column, one column per sample. Counts, TPM or log values all
            work.{" "}
            <button
              type="button"
              disabled={!ready}
              onClick={downloadTemplate}
              className="font-bold text-haem underline underline-offset-4 disabled:opacity-40"
            >
              Download a template
            </button>
          </p>
          <p className="mt-2 text-sm text-muted">
            Files are read in your browser and never uploaded.
          </p>
        </div>
      </div>

      <div ref={resultRef} className="min-w-0 scroll-mt-4 p-6 lg:p-8" aria-live="polite">
        {loadError ? (
          <Message tone="error">{loadError}</Message>
        ) : error ? (
          <Message tone="error">{error}</Message>
        ) : !model ? (
          <p className="text-muted">Loading the model…</p>
        ) : run ? (
          <>
            {run.predictions.length > 1 && (
              <SampleTable
                model={model}
                run={run}
                selected={selected}
                onSelect={setSelected}
                onDownload={() =>
                  download("tissue-of-origin-results.csv", resultsToCsv(model, run.predictions))
                }
              />
            )}
            <Result
              model={model}
              prediction={run.predictions[selected]}
              known={run.known[run.predictions[selected].sample]}
              geneNames={geneNames}
              onCopyLink={active ? copyLink : undefined}
              copied={copied}
              source={run.predictions.length === 1 ? run.source : undefined}
              onDownload={
                run.predictions.length === 1
                  ? () =>
                      download("tissue-of-origin-results.csv", resultsToCsv(model, run.predictions))
                  : undefined
              }
            />
          </>
        ) : (
          <Empty model={model} />
        )}
      </div>
    </div>
  );
}

function ExampleButton(props: {
  label: string;
  title: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={props.title}
      aria-label={props.title}
      aria-pressed={props.active}
      disabled={props.disabled}
      onClick={props.onClick}
      className={`rounded-md border px-1 py-1.5 text-xs font-bold transition-colors disabled:cursor-wait ${
        props.active
          ? "border-haem bg-haem text-white"
          : "border-line text-ink hover:border-haem hover:text-haem"
      }`}
    >
      {props.label}
    </button>
  );
}

function Message({ tone, children }: { tone: "error"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className="rounded-xl border border-eosin/30 bg-eosin-soft p-5 leading-relaxed text-ink"
    >
      <p className="font-bold">That file could not be used</p>
      <p className="mt-1 text-sm">{children}</p>
    </div>
  );
}

function Empty({ model }: { model: Model }) {
  return (
    <div>
      <div className="grid grid-cols-6 gap-1 sm:grid-cols-11" aria-hidden>
        {model.classes.map((c) => (
          <div
            key={c}
            className="flex aspect-[4/3] items-center justify-center rounded-[3px] bg-paper text-[10px] font-bold text-muted/60"
          >
            {c}
          </div>
        ))}
      </div>
      <p className="mt-6 max-w-md text-muted">
        Pick a tumour on the left or upload a file. The model will shade each of the 33 cancer types
        by how likely it is and show the genes behind the call.
      </p>
    </div>
  );
}

function SampleTable(props: {
  model: Model;
  run: Run;
  selected: number;
  onSelect: (i: number) => void;
  onDownload: () => void;
}) {
  const { run, selected, onSelect, onDownload } = props;
  const hasKnown = Object.keys(run.known).length > 0;
  const lows = run.predictions.filter((p) => p.lowConfidence).length;
  const correct = run.predictions.filter((p) => run.known[p.sample] === p.predicted).length;
  return (
    <div className="mb-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">
          {run.predictions.length} samples from {run.source}
        </h2>
        <button
          type="button"
          onClick={onDownload}
          className="text-sm font-bold text-haem underline underline-offset-4"
        >
          Download results (CSV)
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">
        {hasKnown && `${correct} of ${run.predictions.length} match the TCGA label. `}
        {lows} low-confidence {lows === 1 ? "call" : "calls"}. Select a row to see its details.
      </p>
      <div className="mt-3 max-h-64 overflow-auto rounded-lg border border-line">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-surface text-muted">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-normal">Sample</th>
              {hasKnown && <th className="px-3 py-2 font-normal">TCGA label</th>}
              <th className="px-3 py-2 font-normal">Prediction</th>
              <th className="px-3 py-2 text-right font-normal">Confidence</th>
            </tr>
          </thead>
          <tbody>
            {run.predictions.map((p, i) => {
              const known = run.known[p.sample];
              return (
                <tr
                  key={p.sample}
                  onClick={() => onSelect(i)}
                  className={`cursor-pointer border-b border-line last:border-0 ${
                    i === selected ? "bg-haem-soft" : "hover:bg-paper"
                  }`}
                >
                  <td className="px-3 py-1.5">
                    <button type="button" className="text-left" onClick={() => onSelect(i)}>
                      {p.sample}
                    </button>
                  </td>
                  {hasKnown && <td className="px-3 py-1.5 text-muted">{known}</td>}
                  <td
                    className={`px-3 py-1.5 font-bold ${known && known !== p.predicted ? "text-eosin" : ""}`}
                  >
                    {p.predicted}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {p.lowConfidence && (
                      <span className="mr-2 rounded bg-amber-soft px-1.5 py-0.5 text-xs font-bold text-amber">
                        low
                      </span>
                    )}
                    {pct(p.confidence)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
