import { ImageResponse } from "next/og";

export const alt = "Tissue of Origin: predict which of 33 cancer types a tumour came from";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TYPES = [
  "ACC",
  "BLCA",
  "BRCA",
  "CESC",
  "CHOL",
  "COAD",
  "DLBC",
  "ESCA",
  "GBM",
  "HNSC",
  "KICH",
  "KIRC",
  "KIRP",
  "LAML",
  "LGG",
  "LIHC",
  "LUAD",
  "LUSC",
  "MESO",
  "OV",
  "PAAD",
  "PCPG",
  "PRAD",
  "READ",
  "SARC",
  "SKCM",
  "STAD",
  "TGCT",
  "THCA",
  "THYM",
  "UCEC",
  "UCS",
  "UVM",
];
// Shading for an illustrative call (thyroid), so the card shows what a result looks like.
const SHADE: Record<string, number> = { THCA: 1, HNSC: 0.18, LUAD: 0.12, PRAD: 0.06, BRCA: 0.08 };

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#f5f4f9",
        padding: "64px 72px",
        color: "#1d1b33",
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 700 }}
      >
        <div style={{ display: "flex", position: "relative", width: 44, height: 44 }}>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: 34,
              height: 34,
              borderRadius: 17,
              background: "#3f3d99",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 14,
              top: 14,
              width: 30,
              height: 30,
              borderRadius: 15,
              background: "#c8336c",
              opacity: 0.85,
            }}
          />
        </div>
        Tissue of Origin
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 84, fontWeight: 700, letterSpacing: -3, lineHeight: 1 }}>
          Where did this tumour start?
        </div>
        <div style={{ fontSize: 32, color: "#5f5c78", marginTop: 20 }}>
          RNA-seq in, one of 33 TCGA cancer types out, with the genes behind the call.
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {TYPES.map((t) => {
          const s = SHADE[t] ?? 0;
          const top = s === 1;
          return (
            <div
              key={t}
              style={{
                width: 90,
                height: 34,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 4,
                fontSize: 15,
                fontWeight: 700,
                background: top ? "#c8336c" : s > 0 ? `rgba(63,61,153,${0.15 + s * 2})` : "#e8e7f7",
                color: top || s > 0.1 ? "#ffffff" : "#5f5c78",
              }}
            >
              {t}
            </div>
          );
        })}
      </div>
    </div>,
    size,
  );
}
