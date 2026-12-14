/**
 * Plain-English layer for non-specialists: everyday names for the 33 cancer types, the organ each
 * one starts in (for the body map), well-known diagnostic marker genes, and a one-paragraph
 * summary of a prediction.
 */
import type { Model, Prediction } from "./model";

/** Everyday name for each TCGA type, written to finish "looks most like …". */
export const LAY_NAME: Record<string, string> = {
  ACC: "adrenal gland cancer",
  BLCA: "bladder cancer",
  BRCA: "breast cancer",
  CESC: "cervical cancer",
  CHOL: "bile duct cancer",
  COAD: "colon cancer",
  DLBC: "lymphoma, a cancer of immune cells",
  ESCA: "oesophageal (food pipe) cancer",
  GBM: "glioblastoma, a brain tumour",
  HNSC: "head and neck cancer",
  KICH: "kidney cancer (chromophobe type)",
  KIRC: "kidney cancer (clear cell type)",
  KIRP: "kidney cancer (papillary type)",
  LAML: "leukaemia, a blood cancer",
  LGG: "a lower-grade brain tumour",
  LIHC: "liver cancer",
  LUAD: "lung cancer (adenocarcinoma)",
  LUSC: "lung cancer (squamous cell)",
  MESO: "mesothelioma, a cancer of the lining around the lungs",
  OV: "ovarian cancer",
  PAAD: "pancreatic cancer",
  PCPG: "a nerve-cell tumour of the adrenal gland",
  PRAD: "prostate cancer",
  READ: "rectal cancer",
  SARC: "sarcoma, a cancer of soft tissue such as muscle or fat",
  SKCM: "skin melanoma",
  STAD: "stomach cancer",
  TGCT: "testicular cancer",
  THCA: "thyroid cancer",
  THYM: "a thymus tumour",
  UCEC: "womb (endometrial) cancer",
  UCS: "womb carcinosarcoma",
  UVM: "melanoma of the eye",
};

/** Short everyday name, for lists of candidates. */
export const SHORT_NAME: Record<string, string> = {
  ACC: "adrenal cancer",
  BLCA: "bladder cancer",
  BRCA: "breast cancer",
  CESC: "cervical cancer",
  CHOL: "bile duct cancer",
  COAD: "colon cancer",
  DLBC: "lymphoma",
  ESCA: "oesophageal cancer",
  GBM: "glioblastoma",
  HNSC: "head and neck cancer",
  KICH: "chromophobe kidney cancer",
  KIRC: "clear cell kidney cancer",
  KIRP: "papillary kidney cancer",
  LAML: "leukaemia",
  LGG: "lower-grade brain tumour",
  LIHC: "liver cancer",
  LUAD: "lung adenocarcinoma",
  LUSC: "squamous lung cancer",
  MESO: "mesothelioma",
  OV: "ovarian cancer",
  PAAD: "pancreatic cancer",
  PCPG: "adrenal nerve-cell tumour",
  PRAD: "prostate cancer",
  READ: "rectal cancer",
  SARC: "sarcoma",
  SKCM: "skin melanoma",
  STAD: "stomach cancer",
  TGCT: "testicular cancer",
  THCA: "thyroid cancer",
  THYM: "thymus tumour",
  UCEC: "womb cancer",
  UCS: "womb carcinosarcoma",
  UVM: "eye melanoma",
};

/** Where each type starts, for the body map. */
export type Organ =
  | "brain"
  | "eye"
  | "headNeck"
  | "thyroid"
  | "thymus"
  | "lung"
  | "chestLining"
  | "breast"
  | "oesophagus"
  | "stomach"
  | "liver"
  | "bileDuct"
  | "pancreas"
  | "adrenal"
  | "kidney"
  | "colon"
  | "rectum"
  | "bladder"
  | "prostate"
  | "testis"
  | "uterus"
  | "cervix"
  | "ovary"
  | "skin"
  | "blood"
  | "lymph"
  | "softTissue";

export const ORGAN_OF: Record<string, Organ> = {
  ACC: "adrenal",
  BLCA: "bladder",
  BRCA: "breast",
  CESC: "cervix",
  CHOL: "bileDuct",
  COAD: "colon",
  DLBC: "lymph",
  ESCA: "oesophagus",
  GBM: "brain",
  HNSC: "headNeck",
  KICH: "kidney",
  KIRC: "kidney",
  KIRP: "kidney",
  LAML: "blood",
  LGG: "brain",
  LIHC: "liver",
  LUAD: "lung",
  LUSC: "lung",
  MESO: "chestLining",
  OV: "ovary",
  PAAD: "pancreas",
  PCPG: "adrenal",
  PRAD: "prostate",
  READ: "rectum",
  SARC: "softTissue",
  SKCM: "skin",
  STAD: "stomach",
  TGCT: "testis",
  THCA: "thyroid",
  THYM: "thymus",
  UCEC: "uterus",
  UCS: "uterus",
  UVM: "eye",
};

export const ORGAN_LABEL: Record<Organ, string> = {
  brain: "Brain",
  eye: "Eye",
  headNeck: "Mouth and throat",
  thyroid: "Thyroid",
  thymus: "Thymus",
  lung: "Lung",
  chestLining: "Lining of the lungs",
  breast: "Breast",
  oesophagus: "Oesophagus",
  stomach: "Stomach",
  liver: "Liver",
  bileDuct: "Bile ducts",
  pancreas: "Pancreas",
  adrenal: "Adrenal glands",
  kidney: "Kidneys",
  colon: "Colon",
  rectum: "Rectum",
  bladder: "Bladder",
  prostate: "Prostate",
  testis: "Testes",
  uterus: "Womb",
  cervix: "Cervix",
  ovary: "Ovaries",
  skin: "Skin",
  blood: "Blood",
  lymph: "Lymph nodes",
  softTissue: "Soft tissue",
};

/** Probability summed over the types that start in each organ. */
export function organProbabilities(p: Prediction): Map<Organ, number> {
  const out = new Map<Organ, number>();
  for (const { type, p: prob } of p.probabilities) {
    const organ = ORGAN_OF[type];
    if (organ) out.set(organ, (out.get(organ) ?? 0) + prob);
  }
  return out;
}

export interface Marker {
  /** cancer types this gene is a recognised marker for */
  types: string[];
  /** what it is, in plain words */
  note: string;
}

/**
 * Genes that pathologists or the literature already use to recognise a tissue. Only genes in the
 * model are listed. A gene is badged only when it is a marker for the predicted type and is
 * higher than usual in the sample.
 */
export const MARKERS: Record<string, Marker> = {
  TG: {
    types: ["THCA"],
    note: "Thyroglobulin, the protein the thyroid uses to make thyroid hormone.",
  },
  TSHR: {
    types: ["THCA"],
    note: "Receptor for thyroid-stimulating hormone, found on thyroid cells.",
  },
  ALB: { types: ["LIHC"], note: "Albumin, the main blood protein, made by the liver." },
  NAPSA: {
    types: ["LUAD"],
    note: "Napsin A, a stain pathologists use to recognise lung adenocarcinoma.",
  },
  SFTPB: { types: ["LUAD"], note: "Surfactant protein B, made by the air-sac cells of the lung." },
  SFTPA2: {
    types: ["LUAD"],
    note: "Surfactant protein A2, made by the air-sac cells of the lung.",
  },
  SFTPD: { types: ["LUAD"], note: "Surfactant protein D, made by the air-sac cells of the lung." },
  "NKX3-1": {
    types: ["PRAD"],
    note: "A prostate-specific gene switch, used as a stain for prostate cancer.",
  },
  SLC45A3: { types: ["PRAD"], note: "Prostein, a protein made almost only by prostate cells." },
  UPK1A: { types: ["BLCA"], note: "Uroplakin, part of the waterproof lining of the bladder." },
  UPK1B: { types: ["BLCA"], note: "Uroplakin, part of the waterproof lining of the bladder." },
  UPK2: { types: ["BLCA"], note: "Uroplakin, part of the waterproof lining of the bladder." },
  UPK3A: { types: ["BLCA"], note: "Uroplakin, part of the waterproof lining of the bladder." },
  UPK3B: { types: ["MESO"], note: "Made by mesothelial cells, which line the chest and abdomen." },
  MSLN: { types: ["MESO"], note: "Mesothelin, made by the cells that line the chest and abdomen." },
  ITLN1: {
    types: ["MESO"],
    note: "Intelectin-1, made by mesothelial cells lining the body cavities.",
  },
  GATA3: {
    types: ["BRCA", "BLCA"],
    note: "A gene switch used as a stain for breast and bladder tumours.",
  },
  ESR1: {
    types: ["BRCA", "UCEC"],
    note: "Oestrogen receptor, tested routinely in breast and womb cancers.",
  },
  PGR: {
    types: ["BRCA", "UCEC"],
    note: "Progesterone receptor, tested routinely in breast and womb cancers.",
  },
  SOX10: {
    types: ["SKCM"],
    note: "A gene switch of pigment and nerve-support cells, used as a melanoma stain.",
  },
  MIA: {
    types: ["SKCM", "UVM"],
    note: "Melanoma inhibitory activity, a protein released by melanoma cells.",
  },
  GPR143: { types: ["SKCM", "UVM"], note: "A protein of pigment-making cells." },
  CDX2: { types: ["COAD", "READ"], note: "A gut gene switch, used as a stain for bowel cancer." },
  WT1: {
    types: ["OV", "MESO"],
    note: "Wilms tumour 1, a stain for serous ovarian cancer and mesothelioma.",
  },
  PAX8: {
    types: ["OV", "KIRC", "KIRP", "KICH", "THCA", "UCEC"],
    note: "A gene switch used as a stain for kidney, thyroid, ovarian and womb tumours.",
  },
  GFAP: {
    types: ["GBM", "LGG"],
    note: "Glial fibrillary acidic protein, made by the support cells of the brain.",
  },
  CD19: {
    types: ["DLBC"],
    note: "A surface protein of B cells, the immune cells that make antibodies.",
  },
  CD22: {
    types: ["DLBC"],
    note: "A surface protein of B cells, the immune cells that make antibodies.",
  },
  CD79A: { types: ["DLBC"], note: "Part of the B-cell receptor, used as a B-cell lymphoma stain." },
  MS4A1: { types: ["DLBC"], note: "CD20, the B-cell protein targeted by the drug rituximab." },
  MPO: {
    types: ["LAML"],
    note: "Myeloperoxidase, an enzyme of the white blood cells affected in AML.",
  },
  DBH: { types: ["PCPG"], note: "Dopamine beta-hydroxylase, the enzyme that makes noradrenaline." },
  CHGA: {
    types: ["PCPG"],
    note: "Chromogranin A, a classic stain for hormone-releasing nerve-like cells.",
  },
  CHGB: { types: ["PCPG"], note: "Chromogranin B, found in hormone-releasing nerve-like cells." },
  POU5F1: {
    types: ["TGCT"],
    note: "OCT4, a stem-cell gene switch used as a stain for germ cell tumours.",
  },
  STAR: {
    types: ["ACC"],
    note: "Moves cholesterol into the cell's power plants to start making steroid hormones.",
  },
  CYP17A1: { types: ["ACC"], note: "An enzyme that makes steroid hormones in the adrenal cortex." },
  CYP21A2: { types: ["ACC"], note: "An enzyme the adrenal cortex needs to make cortisol." },
  INHA: { types: ["ACC"], note: "Inhibin alpha, a stain for adrenal cortex tumours." },
  PRSS1: { types: ["PAAD"], note: "Trypsin, a digestive enzyme made by the pancreas." },
  PGC: { types: ["STAD"], note: "Pepsinogen C, a digestive enzyme made by the stomach lining." },
  CDKN2A: {
    types: ["CESC", "HNSC"],
    note: "p16, switched on by HPV infection; a standard stain for HPV-driven cancers.",
  },
  TP63: {
    types: ["LUSC", "HNSC", "CESC", "ESCA"],
    note: "p63, a stain for squamous (skin-like) cancers.",
  },
};

export function markerFor(gene: string, type: string): Marker | undefined {
  const m = MARKERS[gene];
  return m && m.types.includes(type) ? m : undefined;
}

const pctText = (p: number) =>
  p >= 0.995 ? "over 99%" : p < 0.005 ? "under 1%" : `${Math.round(p * 100)}%`;

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** A short plain-English reading of one prediction. */
export function plainSummary(model: Model, p: Prediction, nGenes = 12): string {
  const lay = (t: string) => LAY_NAME[t] ?? model.classNames[t] ?? t;
  const short = (t: string) => SHORT_NAME[t] ?? t;
  const [first, second, third] = p.probabilities;
  const parts: string[] = [];

  if (p.lowConfidence) {
    const candidates = [first, second, third]
      .filter((x) => x && x.p >= 0.05)
      .map((x) => `${short(x.type)} (${pctText(x.p)})`);
    parts.push(
      `The model is unsure about this sample. Its best guesses are ${list(candidates)}. ` +
        "Treat these as possibilities to check, not an answer.",
    );
  } else {
    const how = p.confidence >= 0.95 ? "very confident" : "fairly confident";
    parts.push(
      `This sample looks most like ${lay(first.type)}. The model is ${how} (${pctText(first.p)}).`,
    );
    if (second && second.p >= 0.05) {
      parts.push(`The next most likely is ${short(second.type)} (${pctText(second.p)}).`);
    }
  }

  const markers = p.contributions
    .slice(0, nGenes)
    .filter((g) => g.zScore > 0 && markerFor(g.gene, p.predicted))
    .map((g) => g.gene);
  const verb = markers.length === 1 ? "is a marker" : "are markers";
  if (markers.length > 0 && !p.lowConfidence) {
    parts.push(
      `Among the genes behind the call, ${list(markers)} ${verb} that pathologists already use ` +
        "to recognise this kind of tumour.",
    );
  } else if (markers.length > 0) {
    parts.push(
      `The top guess leans on ${list(markers)}, which ${markers.length === 1 ? "is a marker" : "are markers"} ` +
        `for ${short(p.predicted)}. If this sample is a metastasis, those genes may come from the ` +
        "organ it grew in rather than from the tumour itself.",
    );
  }
  return parts.join(" ");
}
