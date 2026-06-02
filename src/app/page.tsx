import { CorpusBuilder } from "@/components/CorpusBuilder";
import { getCapabilities, getMissingGoogleConfig } from "@/lib/env";

export default function Home() {
  const missingGoogleConfig = getMissingGoogleConfig();
  const capabilities = getCapabilities();

  return (
    <main className="page-shell">
      <section className="hero">
        <div className="brand-row">
          <span className="brand-mark" aria-hidden="true" />
          <span>Korpus</span>
        </div>
        <div className="hero-copy">
          <p className="eyebrow">NotebookLM corpus builder</p>
          <h1>Korpus turns an R&D question into a legally traceable NotebookLM-ready corpus.</h1>
          <p className="lede">
            Sign in with Google, enter a research question, and generate a structured Drive
            folder with manifests, rights metadata, and import instructions.
          </p>
        </div>
      </section>

      <CorpusBuilder
        googleAuthConfigured={missingGoogleConfig.length === 0}
        missingGoogleConfig={missingGoogleConfig}
        capabilities={capabilities}
      />
    </main>
  );
}
