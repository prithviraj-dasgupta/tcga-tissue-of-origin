import { fullName, type Model, type Prediction } from "@/lib/model";
import { markerFor, plainSummary } from "@/lib/plain";
import BodyMap from "./BodyMap";

const N_TOP_TYPES = 5;
const N_GENES = 12;

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

export const pct = (p: number) =>
  p >= 0.995 ? ">99%" : p < 0.005 ? "<1%" : `${(p * 100).toFixed(0)}%`;

export default function Result(props: {
  model: Model;
  prediction: Prediction;
  known?: string;
  source?: string;
  onDownload?: () => void;
  geneNames: Record<string, string>;
  onCopyLink?: () => void;
  copied?: boolean;
}) {
  const { model, prediction: p, known, source, onDownload, geneNames, onCopyLink, copied } = props;
  const name = fullName(model, p.predicted);
  const byType = Object.fromEntries(p.probabilities.map((x) => [x.type, x.p]));
  const genes = p.contributions.slice(0, N_GENES);
  const maxContribution = Math.max(...genes.map((g) => g.contribution), 1e-9);

  return (
    <article key={p.sample}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted">
        <p>{source ?? p.sample}</p>
        <div className="flex gap-4">
          {onCopyLink && (
            <button
              type="button"
              onClick={onCopyLink}
              className="font-bold text-haem underline underline-offset-4"
            >
              {copied ? "Link copied" : "Copy link"}
            </button>
          )}
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="font-bold text-haem underline underline-offset-4"
            >
              Download result (CSV)
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">Most likely origin</p>
          <h2 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">{name}</h2>
          <p className="mt-1 text-sm font-bold text-haem">{p.predicted}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-sm text-muted">Confidence</p>
          <p
            className={`text-4xl font-bold tracking-tight ${p.lowConfidence ? "text-amber" : "text-ink"}`}
          >
            {pct(p.confidence)}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-2">
        {known && (
          <p
            className={`rounded-lg px-4 py-2.5 text-sm ${
              known === p.predicted ? "bg-haem-soft text-haem" : "bg-eosin-soft text-ink"
            }`}
          >
            {known === p.predicted ? (
              <>Matches the TCGA label.</>
            ) : (
              <>
                <strong>Does not match the TCGA label</strong>, which is {fullName(model, known)} (
                {known}). The model gives it {pct(byType[known] ?? 0)}.
              </>
            )}
          </p>
        )}
        {p.warnings.map((w) => (
          <p
            key={w}
            className="rounded-lg bg-amber-soft px-4 py-2.5 text-sm leading-relaxed text-amber"
          >
            {w}
          </p>
        ))}
        <p className="text-sm text-muted">
          {p.genesFound.toLocaleString()} of {p.genesTotal.toLocaleString()} model genes found in
          this sample.
        </p>
      </div>

      <p className="mt-6 max-w-2xl border-l-4 border-haem pl-4 leading-relaxed sm:text-lg">
        {plainSummary(model, p)}
      </p>

      <div className="mt-8 grid gap-8 md:grid-cols-[11rem_1fr]">
        <BodyMap prediction={p} />
        <div className="min-w-0">
          <section>
            <h3 className="font-bold">All 33 cancer types</h3>
            <p className="mt-1 text-sm text-muted">Darker means more likely.</p>
            <div className="mt-3 grid grid-cols-6 gap-1 sm:grid-cols-11">
              {model.classes.map((c) => {
                const prob = byType[c] ?? 0;
                const alpha = Math.sqrt(prob);
                return (
                  <div
                    key={c}
                    title={`${fullName(model, c)}: ${pct(prob)}`}
                    className={`flex aspect-[4/3] items-center justify-center rounded-[3px] text-[10px] font-bold ${
                      c === p.predicted ? "ring-2 ring-eosin ring-offset-1" : ""
                    } ${alpha > 0.45 ? "text-white" : "text-muted"}`}
                    style={{
                      backgroundColor: `color-mix(in srgb, var(--haem) ${Math.round(alpha * 100)}%, var(--paper))`,
                    }}
                  >
                    {c}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="mt-8">
            <h3 className="font-bold">Top {N_TOP_TYPES} candidates</h3>
            <ol className="mt-3 space-y-2.5">
              {p.probabilities.slice(0, N_TOP_TYPES).map((x, i) => (
                <li
                  key={x.type}
                  className="grid grid-cols-[1fr_3.5rem] items-center gap-x-3 gap-y-1 text-sm"
                >
                  <span className="truncate">
                    <span className="font-bold">{x.type}</span>{" "}
                    <span className="text-muted">{fullName(model, x.type)}</span>
                  </span>
                  <span className="text-right font-bold">{pct(x.p)}</span>
                  <span className="col-span-2 h-1.5 rounded-full bg-paper">
                    <span
                      className="bar-fill block h-full rounded-full"
                      style={{
                        width: `${Math.max(x.p * 100, 0.5)}%`,
                        backgroundColor: i === 0 ? "var(--eosin)" : "var(--haem)",
                      }}
                    />
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <section className="mt-8">
        <h3 className="font-bold">Genes that pushed towards {p.predicted}</h3>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          The model looks at 2,000 genes. These are the ones that pushed hardest towards{" "}
          {p.predicted}, either by being unusually high (↑) or unusually low (↓) in this sample,
          compared with a typical TCGA tumour. Each bar is the gene&apos;s exact share of the{" "}
          {p.predicted} score.
        </p>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-muted">
            <tr className="border-b border-line">
              <th className="py-2 pr-3 font-normal">Gene</th>
              <th className="hidden py-2 pr-3 font-normal sm:table-cell">Level here</th>
              <th className="w-1/2 py-2 font-normal">Contribution</th>
            </tr>
          </thead>
          <tbody>
            {genes.map((g) => (
              <tr key={g.gene} className="border-b border-line last:border-0">
                <td className="py-2 pr-3 align-top">
                  <a
                    href={`https://www.genecards.org/cgi-bin/carddisp.pl?gene=${encodeURIComponent(g.gene)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold hover:text-haem hover:underline"
                  >
                    {g.gene}
                  </a>
                  <span
                    className={`ml-1 font-bold sm:hidden ${g.zScore > 0 ? "text-haem" : "text-eosin"}`}
                  >
                    {g.zScore > 0 ? "↑" : "↓"}
                  </span>
                  {(() => {
                    const marker = g.zScore > 0 ? markerFor(g.gene, p.predicted) : undefined;
                    return (
                      <>
                        {marker && (
                          <span className="ml-2 rounded bg-haem-soft px-1.5 py-0.5 text-xs font-bold text-haem">
                            Known marker
                          </span>
                        )}
                        <span className="block text-xs text-muted">
                          {marker ? marker.note : (geneNames[g.gene] ?? "")}
                        </span>
                      </>
                    );
                  })()}
                </td>
                <td className="hidden py-2 pr-3 align-top whitespace-nowrap text-muted sm:table-cell">
                  <span
                    aria-hidden
                    className={`mr-1 font-bold ${g.zScore > 0 ? "text-haem" : "text-eosin"}`}
                  >
                    {g.zScore > 0 ? "↑" : "↓"}
                  </span>
                  <span className="sr-only">
                    {g.zScore > 0 ? "Higher" : "Lower"} than typical,{" "}
                  </span>
                  {ordinal(Math.min(99, Math.max(1, Math.round(g.rankPct * 100))))} percentile
                </td>
                <td className="py-2 align-top">
                  <div className="flex items-center gap-2 pt-1">
                    <span className="h-2 flex-1 rounded-full bg-paper">
                      <span
                        className="bar-fill block h-full rounded-full bg-eosin"
                        style={{
                          width: `${Math.max((g.contribution / maxContribution) * 100, 1)}%`,
                        }}
                      />
                    </span>
                    <span className="w-10 text-right text-muted">{g.contribution.toFixed(2)}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </article>
  );
}
