import type { Prediction } from "@/lib/model";
import { ORGAN_LABEL, ORGAN_OF, organProbabilities, type Organ } from "@/lib/plain";

/**
 * A schematic figure with each organ shaded by how likely the tumour started there.
 * Not to anatomical scale; male and female organs share one neutral outline.
 */
const SHAPES: { organ: Organ; el: React.ReactNode }[] = [
  { organ: "brain", el: <ellipse cx="100" cy="34" rx="21" ry="15" /> },
  { organ: "eye", el: <circle cx="111" cy="48" r="4" /> },
  { organ: "headNeck", el: <ellipse cx="100" cy="64" rx="10" ry="5" /> },
  { organ: "thyroid", el: <path d="M90 86 q10 6 20 0 v4 q-10 6 -20 0 z" /> },
  { organ: "thymus", el: <ellipse cx="100" cy="104" rx="7" ry="6" /> },
  {
    organ: "chestLining",
    el: (
      <>
        <ellipse cx="81" cy="130" rx="16" ry="26" fill="none" strokeWidth="3" />
        <ellipse cx="119" cy="130" rx="16" ry="26" fill="none" strokeWidth="3" />
      </>
    ),
  },
  {
    organ: "lung",
    el: (
      <>
        <ellipse cx="81" cy="130" rx="12" ry="22" />
        <ellipse cx="119" cy="130" rx="12" ry="22" />
      </>
    ),
  },
  {
    organ: "breast",
    el: (
      <>
        <circle cx="66" cy="140" r="7" />
        <circle cx="134" cy="140" r="7" />
      </>
    ),
  },
  { organ: "oesophagus", el: <rect x="97.5" y="92" width="5" height="70" rx="2.5" /> },
  { organ: "liver", el: <path d="M66 160 q18 -10 40 -2 q-4 16 -26 18 q-12 0 -14 -16 z" /> },
  { organ: "bileDuct", el: <path d="M95 172 l6 10" strokeWidth="3" fill="none" /> },
  { organ: "stomach", el: <ellipse cx="117" cy="168" rx="13" ry="9" /> },
  { organ: "pancreas", el: <ellipse cx="106" cy="187" rx="15" ry="4" /> },
  {
    organ: "adrenal",
    el: (
      <>
        <circle cx="80" cy="190" r="3.5" />
        <circle cx="120" cy="190" r="3.5" />
      </>
    ),
  },
  {
    organ: "kidney",
    el: (
      <>
        <ellipse cx="80" cy="204" rx="6" ry="10" />
        <ellipse cx="120" cy="204" rx="6" ry="10" />
      </>
    ),
  },
  {
    organ: "colon",
    el: (
      <path
        d="M74 236 V214 q0 -6 6 -6 M120 208 q6 0 6 6 V236 q0 4 -8 6"
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
      />
    ),
  },
  { organ: "rectum", el: <rect x="109" y="240" width="6" height="14" rx="3" /> },
  {
    organ: "ovary",
    el: (
      <>
        <circle cx="86" cy="234" r="3.5" />
        <circle cx="114" cy="234" r="3.5" />
      </>
    ),
  },
  { organ: "uterus", el: <path d="M92 228 h16 q0 12 -8 14 q-8 -2 -8 -14 z" /> },
  { organ: "cervix", el: <rect x="98" y="242" width="4" height="5" rx="1.5" /> },
  { organ: "bladder", el: <ellipse cx="100" cy="253" rx="8" ry="5" /> },
  { organ: "prostate", el: <circle cx="100" cy="263" r="3.5" /> },
  {
    organ: "testis",
    el: (
      <>
        <circle cx="95" cy="278" r="4" />
        <circle cx="105" cy="278" r="4" />
      </>
    ),
  },
];

const WHOLE_BODY: Organ[] = ["skin", "blood", "lymph", "softTissue"];

function shade(p: number) {
  return p < 0.005
    ? "#d6d3e6"
    : `color-mix(in srgb, var(--haem) ${Math.round(Math.sqrt(p) * 100)}%, #d6d3e6)`;
}

export default function BodyMap({ prediction }: { prediction: Prediction }) {
  const probs = organProbabilities(prediction);
  const top = ORGAN_OF[prediction.predicted];
  const pct = (o: Organ) => {
    const p = probs.get(o) ?? 0;
    return p >= 0.995 ? ">99%" : p < 0.005 ? "<1%" : `${Math.round(p * 100)}%`;
  };

  return (
    <figure className="flex flex-col items-center">
      <p className="mb-2 text-center text-sm">
        <span className="text-muted">Most likely site</span>
        <span className="block font-bold text-eosin">{ORGAN_LABEL[top]}</span>
      </p>
      <svg
        viewBox="20 0 160 410"
        className="h-80 w-auto"
        role="img"
        aria-label={`Body map: ${ORGAN_LABEL[top]} most likely`}
      >
        <g fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5">
          <circle cx="100" cy="44" r="30" />
          <rect x="89" y="70" width="22" height="24" rx="6" />
          <rect x="34" y="98" width="20" height="140" rx="10" />
          <rect x="146" y="98" width="20" height="140" rx="10" />
          <rect x="64" y="262" width="32" height="146" rx="15" />
          <rect x="104" y="262" width="32" height="146" rx="15" />
          <rect x="56" y="90" width="88" height="180" rx="28" />
        </g>
        {SHAPES.map(({ organ, el }) => {
          const p = probs.get(organ) ?? 0;
          const isTop = organ === top;
          const color = isTop ? "var(--eosin)" : shade(p);
          return (
            <g key={organ} fill={color} stroke={color} strokeWidth={isTop ? 1.5 : 0.5}>
              <title>{`${ORGAN_LABEL[organ]}: ${pct(organ)}`}</title>
              {el}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 w-full">
        <ul className="flex flex-wrap justify-center gap-1.5 text-xs">
          {WHOLE_BODY.map((o) => {
            const p = probs.get(o) ?? 0;
            const isTop = o === top;
            return (
              <li
                key={o}
                className={`rounded-full px-2.5 py-1 ${isTop ? "bg-eosin font-bold text-white" : p > 0.2 ? "bg-haem text-white" : "bg-haem-soft text-haem"}`}
              >
                {ORGAN_LABEL[o]} {pct(o)}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-center text-xs text-muted">Schematic, not to scale.</p>
      </figcaption>
    </figure>
  );
}
