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

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-5 pt-14 pb-10">
          <h1 className="max-w-3xl text-[clamp(2.5rem,6vw,4.25rem)] leading-[1.02] font-bold tracking-[-0.03em]">
            Where did this tumour start?
          </h1>
          <div className="mt-6 max-w-2xl space-y-4 text-lg leading-relaxed text-muted">
            <p>
              A tumour keeps a lot of the gene activity of the tissue it grew from. I trained a
              model on 9,849 tumours from The Cancer Genome Atlas (TCGA) to pick up that signal
              and guess which of 33 cancer types a new sample looks most like. It also shows you
              the genes it used, so you can check them against the markers pathologists already
              stain for.
            </p>
            <p>
              On 1,970 tumours it never saw during training, it got 96% right. Most of its mistakes
              are between close neighbours, like colon and rectum.
            </p>
          </div>
          <p className="mt-6 max-w-2xl border-l-4 border-amber pl-4 text-sm leading-relaxed">
            <strong>This is a research project, not a diagnostic test.</strong> It has only been
            tested on TCGA data. Please don&apos;t use it to make decisions about a patient.
          </p>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20" aria-label="Classifier">
          <Workbench />
        </section>

        <section id="method" className="border-t border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[1fr_2fr]">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">How it decides</h2>
              <p className="mt-3 leading-relaxed text-muted">
                It&apos;s a logistic regression, which is about as simple as classifiers get. I
                also tried a gradient-boosted tree model (LightGBM). It wasn&apos;t more accurate
                (95.5% against 96.3%), and with the simpler model you can read each gene&apos;s
                share of a call straight off the weights.
              </p>
            </div>
            <ol className="list-decimal space-y-4 pl-5 leading-relaxed marker:font-bold marker:text-haem">
              <li>
                Within each sample, the 2,000 genes the model uses are ranked from lowest to
                highest. That&apos;s why raw counts, TPM and log values all give the same answer.
              </li>
              <li>
                Each gene&apos;s rank is compared with a typical TCGA tumour and turned into a
                z-score. Genes missing from your file are set to the average, so they count neither
                for nor against any cancer type.
              </li>
              <li>
                Every cancer type has a weight for every gene. A type&apos;s score is the sum of
                z-score × weight, which is why the gene bars in the results are exact rather than
                estimated.
              </li>
              <li>
                A softmax turns the 33 scores into probabilities that add up to 1. Calls under 0.70
                are flagged as low confidence. Below that line the model was right only half the
                time on the test set.
              </li>
            </ol>
          </div>
        </section>

        <section id="model-card" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <h2 className="text-3xl font-bold tracking-tight">Model card</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted">
              What it was trained on, how it did on tumours it hadn&apos;t seen, and where it gets
              things wrong.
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
                  97% of test tumours. 98% of these calls were right.
                </Row>
                <Row term="Confidence < 0.70">The other 3%. Right only half the time.</Row>
                <Row term="Metastases">
                  92.5% of 371 TCGA metastases right. That sounds better than it is: almost all of
                  them are melanoma, which is one of the easier cancers to recognise.
                </Row>
                <Row term="Input">
                  One column per sample, HGNC gene symbols in the first column, any per-sample scale
                  that keeps the order of genes (counts, TPM, FPKM, log).
                </Row>
              </dl>
              <div className="space-y-8">
                <div>
                  <h3 className="text-lg font-bold">Where it gets confused</h3>
                  <ul className="mt-3 space-y-2 leading-relaxed text-muted">
                    <li>
                      Colon and rectal cancer get mixed up a lot. They are so alike that many TCGA
                      studies merge them.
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
                  <h3 className="text-lg font-bold">What it can&apos;t do</h3>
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
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-sm text-muted sm:flex-row sm:justify-between sm:gap-8">
          <p className="max-w-2xl">
            Made by Prithviraj Dasgupta (MSc Cancer Biology &amp; Therapeutics, Cardiff). I trained
            the model in Python and moved the prediction step into the browser with the help of AI
            coding tools. Tests check that both versions give the same probabilities.
          </p>
          <a className="shrink-0 underline underline-offset-4 hover:text-ink" href={REPO}>
            Code and analysis on GitHub
          </a>
        </div>
      </footer>
    </>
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
