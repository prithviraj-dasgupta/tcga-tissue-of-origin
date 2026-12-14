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
        <svg width="48" height="48" viewBox="0 0 1024 1024">
          <rect width="1024" height="1024" rx="230" fill="#3f3d99" />
          <circle cx="324.4" cy="683.9" r="41.7" fill="#ffffff" fillOpacity="0.96" />
          <circle cx="535.3" cy="246.5" r="43.4" fill="#ffffff" fillOpacity="0.92" />
          <circle cx="679.7" cy="730.8" r="45.1" fill="#ffffff" fillOpacity="0.88" />
          <circle cx="232.9" cy="462.6" r="46.8" fill="#ffffff" fillOpacity="0.84" />
          <circle cx="756.9" cy="356.2" r="48.5" fill="#ffffff" fillOpacity="0.80" />
          <circle cx="435.0" cy="798.3" r="50.2" fill="#ffffff" fillOpacity="0.75" />
          <circle cx="372.7" cy="243.8" r="51.8" fill="#ffffff" fillOpacity="0.71" />
          <circle cx="800.8" cy="617.5" r="53.5" fill="#ffffff" fillOpacity="0.66" />
          <circle cx="223.2" cy="631.2" r="55.2" fill="#ffffff" fillOpacity="0.61" />
          <circle cx="646.4" cy="224.7" r="56.9" fill="#ffffff" fillOpacity="0.55" />
          <circle cx="608.3" cy="818.9" r="58.6" fill="#ffffff" fillOpacity="0.49" />
          <circle cx="230.0" cy="348.6" r="60.3" fill="#ffffff" fillOpacity="0.42" />
          <circle cx="834.3" cy="441.1" r="62.0" fill="#ffffff" fillOpacity="0.30" />
          <circle cx="512" cy="512" r="159.5" fill="none" stroke="#c8336c" stroke-opacity="0.4" stroke-width="17.6" />
          <circle cx="512" cy="512" r="110" fill="#c8336c" />
        </svg>
        Tissue of Origin
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 84, fontWeight: 700, letterSpacing: -3, lineHeight: 1 }}>
          Where did this tumour start?
        </div>
        <div style={{ fontSize: 32, color: "#5f5c78", marginTop: 20 }}>
          Which of 33 cancer types does a tumour look like, and which genes say so?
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
