import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const schibsted = Schibsted_Grotesk({
  variable: "--font-schibsted",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://tissue-of-origin.vercel.app"),
  title: "Tissue of Origin: predict a tumour's cancer type from RNA-seq",
  description:
    "Upload a tumour RNA-seq profile and see which of 33 TCGA cancer types it most resembles, with the genes behind the call. Runs in your browser. Research use only.",
  openGraph: {
    title: "Tissue of Origin",
    description:
      "Which of 33 cancer types did this tumour come from? An explainable classifier trained on 9,849 TCGA tumours. Research use only.",
    url: "/",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${schibsted.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
