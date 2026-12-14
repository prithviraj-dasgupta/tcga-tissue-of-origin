import Workbench from "@/components/Workbench";
import { Logo } from "@/components/Logo";

const REPO = "https://github.com/prithviraj-dasgupta/tcga-tissue-of-origin";

export default function Home() {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <a href="#" className="flex shrink-0 items-center gap-2.5 font-bold tracking-tight">
            <Logo />
            Tissue of Origin
          </a>
          <nav className="flex items-center gap-4 text-sm text-muted sm:gap-5">
            <a className="hidden hover:text-ink sm:inline" href="#method">
              Method
            </a>
            <a className="hover:text-ink" href="#model-card">
              Model card
            </a>
            <a className="hover:text-ink" href={REPO}>
              Source code
            </a>
          </nav>
        </div>
      </header>

      <div className="bg-haem text-white">
        <p className="mx-auto max-w-6xl px-5 py-2 text-sm">
          Research use only. Not a diagnostic and not for decisions about patients.
        </p>
      </div>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-5 pt-14 pb-10">
          <h1 className="max-w-3xl text-[clamp(2.5rem,6vw,4.25rem)] leading-[1.02] font-bold tracking-[-0.03em]">
            Where did this tumour start?
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
            Give it a tumour&apos;s RNA-seq profile and a classifier trained on 9,849 TCGA tumours
            estimates which of 33 cancer types it most resembles, then shows the genes that drove
            the call. Everything runs in your browser, so your data never leaves this page.
          </p>
          <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-3 text-sm">
            <Fact term="Cancer types" value="33" />
            <Fact term="Genes read" value="2,000" />
            <Fact term="Held-out test accuracy" value="96.3%" />
            <Fact term="Low-confidence cut-off" value="0.70" />
          </dl>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20" aria-label="Classifier">
          <Workbench />
        </section>

        <section id="method" className="border-t border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[1fr_2fr]">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">How a call is made</h2>
              <p className="mt-3 leading-relaxed text-muted">
                A multinomial logistic regression, chosen because every call can be explained
                exactly. No approximations, no black box.
              </p>
            </div>
            <ol className="grid gap-6 sm:grid-cols-2">
              <Step n={1} title="Rank the genes within the sample">
                Each of the 2,000 model genes is replaced by its rank percentile inside that one
                sample. Counts, TPM, FPKM and log values therefore give the same answer.
              </Step>
              <Step n={2} title="Compare with a typical TCGA tumour">
                Each rank is turned into a z-score using the training-set mean and spread. Missing
                genes are set to the average, so they add nothing.
              </Step>
              <Step n={3} title="Score every cancer type">
                Each type has one weight per gene. A type&apos;s score is the sum of z-score ×
                weight, so each gene&apos;s share of the score is known exactly.
              </Step>
              <Step n={4} title="Turn scores into probabilities">
                A softmax converts the 33 scores into probabilities that add up to 1. Calls below
                0.70 are flagged as low confidence.
              </Step>
            </ol>
          </div>
        </section>

        <section id="model-card" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <h2 className="text-3xl font-bold tracking-tight">Model card</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted">
              What the model was trained on, how well it did on tumours it had never seen, and where
              it is known to struggle.
            </p>
            <div className="mt-10 grid gap-12 md:grid-cols-2">
              <dl className="divide-y divide-line border-y border-line">
                <Row term="Training data">
                  TCGA PanCanAtlas RNA-seq, primary tumours, one per patient. 7,879 for training,
                  1,970 held out for testing.
                </Row>
                <Row term="Model">
                  Within-sample rank percentiles, standardised, then multinomial logistic regression
                  (scikit-learn, C = 0.1) on the 2,000 most variable genes. Four sex-chromosome
                  genes were removed so the model cannot lean on patient sex.
                </Row>
                <Row term="Held-out test set">96.3% accuracy, macro-F1 0.946.</Row>
                <Row term="Confidence ≥ 0.70">
                  96.7% of test tumours, of which 97.9% were correct.
                </Row>
                <Row term="Confidence < 0.70">Right only 50% of the time.</Row>
                <Row term="Metastases">
                  92.5% of 371 TCGA metastases correct, but almost all of them are melanoma.
                </Row>
                <Row term="Input">
                  One column per sample, HGNC gene symbols in the first column, any per-sample scale
                  that keeps the order of genes (counts, TPM, FPKM, log).
                </Row>
              </dl>
              <div className="space-y-8">
                <div>
                  <h3 className="text-lg font-bold">Known weak spots</h3>
                  <ul className="mt-3 space-y-2 leading-relaxed text-muted">
                    <li>
                      Rectum and colon adenocarcinoma are often confused. TCGA itself often merges
                      them.
                    </li>
                    <li>Uterine carcinosarcoma is confused with endometrial carcinoma.</li>
                    <li>Cholangiocarcinoma is confused with liver and pancreatic cancer.</li>
                    <li>Oesophageal carcinoma is confused with stomach adenocarcinoma.</li>
                    <li>
                      In the metastasis test, the wrong calls were mostly melanomas called as
                      sarcoma, uveal melanoma or lymphoma.
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="text-lg font-bold">Limits</h3>
                  <ul className="mt-3 space-y-2 leading-relaxed text-muted">
                    <li>
                      Trained and tested only on TCGA. Not validated on other cohorts, sequencing
                      protocols, biopsies or clinical samples.
                    </li>
                    <li>
                      It can only answer with one of the 33 TCGA types, even for a tumour that is
                      none of them.
                    </li>
                    <li>
                      A metastasis carries the host organ&apos;s cells too, which can pull the call
                      towards the site rather than the origin.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-sm text-muted sm:flex-row sm:justify-between">
          <p>
            Built by Prithviraj Dasgupta. Model trained in Python; prediction re-implemented in
            TypeScript and tested against the Python package.
          </p>
          <a className="underline underline-offset-4 hover:text-ink" href={REPO}>
            Code, data and analysis on GitHub
          </a>
        </div>
      </footer>
    </>
  );
}

function Fact({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-muted">{term}</dt>
      <dd className="text-xl font-bold">{value}</dd>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-haem-soft text-sm font-bold text-haem"
      >
        {n}
      </span>
      <div>
        <h3 className="font-bold">{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">{children}</p>
      </div>
    </li>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="font-bold">{term}</dt>
      <dd className="leading-relaxed text-muted">{children}</dd>
    </div>
  );
}
