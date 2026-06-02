"use client";

import { FormEvent, useMemo, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import type { KorpusCapabilities } from "@/lib/env";

type BuildStatus = "idle" | "building" | "success" | "error";

type BuildResult = {
  runId: string;
  query: string;
  driveFolderId: string;
  driveFolderUrl: string;
  status: "SUCCESS";
  files: Array<{
    name: string;
    relativePath: string;
    driveFileId: string;
    driveUrl: string;
    notebooklmReady: boolean;
  }>;
};

type BuildError = {
  code?: string;
  error: string;
};

type CorpusBuilderProps = {
  googleAuthConfigured: boolean;
  missingGoogleConfig: string[];
  capabilities: KorpusCapabilities;
};

export function CorpusBuilder({
  googleAuthConfigured,
  missingGoogleConfig,
  capabilities
}: CorpusBuilderProps) {
  const { data: session, status: sessionStatus } = useSession();
  const [query, setQuery] = useState("solid state fermentation brewer's spent grain");
  const [status, setStatus] = useState<BuildStatus>("idle");
  const [result, setResult] = useState<BuildResult | null>(null);
  const [error, setError] = useState<BuildError | null>(null);

  const signedIn = sessionStatus === "authenticated";
  const canSubmit = googleAuthConfigured && signedIn && status !== "building" && query.trim().length > 0;

  const capabilityText = useMemo(() => {
    const states = [
      `Live search: ${capabilities.liveSearchEnabled ? "on" : "off"}`,
      `PDF download: ${capabilities.pdfDownloadEnabled ? "on" : "off"}`,
      `Patent search: ${capabilities.patentSearchEnabled ? "on" : "off"}`
    ];

    return states.join(" | ");
  }, [capabilities]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("building");
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/corpus/build", {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          query
        })
      });

      const payload = (await response.json()) as BuildResult | BuildError;

      if (!response.ok) {
        throw payload;
      }

      setResult(payload as BuildResult);
      setStatus("success");
    } catch (caughtError) {
      const parsedError = caughtError as Partial<BuildError>;
      setError({
        code: parsedError.code,
        error: parsedError.error || "Corpus generation failed."
      });
      setStatus("error");
    }
  }

  return (
    <section className="builder-panel" aria-label="Generate corpus">
      <div className="auth-strip">
        <div>
          <p className="label">Google session</p>
          <p className="auth-state">
            {sessionStatus === "loading"
              ? "Checking session..."
              : signedIn
                ? session.user?.email || "Signed in"
                : "Not signed in"}
          </p>
        </div>
        <div className="auth-actions">
          {signedIn ? (
            <button className="button secondary" type="button" onClick={() => signOut()}>
              Sign out
            </button>
          ) : (
            <button
              className="button secondary"
              type="button"
              disabled={!googleAuthConfigured}
              onClick={() => signIn("google", { callbackUrl: "/" })}
            >
              Sign in with Google
            </button>
          )}
        </div>
      </div>

      {!googleAuthConfigured ? (
        <div className="notice error">
          Missing Google client configuration: {missingGoogleConfig.join(", ")}.
        </div>
      ) : null}

      <form className="corpus-form" onSubmit={onSubmit}>
        <label htmlFor="query">R&D question or research topic</label>
        <textarea
          id="query"
          value={query}
          rows={4}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="solid state fermentation brewer's spent grain"
        />
        <button className="button primary" type="submit" disabled={!canSubmit}>
          {status === "building" ? "Generating corpus..." : "Generate corpus"}
        </button>
      </form>

      <div className="status-block">
        <p className="label">Status</p>
        <p>
          {status === "idle"
            ? signedIn
              ? "Ready to generate a Drive corpus."
              : "Sign in to create a corpus in your Google Drive."
            : status === "building"
              ? "Creating Drive folders and uploading generated corpus files."
              : status === "success"
                ? "Corpus generated successfully."
                : "Corpus generation failed."}
        </p>
      </div>

      {error ? (
        <div className="notice error">
          <strong>{error.error}</strong>
          {error.code ? <span> Error code: {error.code}</span> : null}
        </div>
      ) : null}

      {result ? (
        <div className="result-block">
          <p className="label">Drive corpus</p>
          <a className="folder-link" href={result.driveFolderUrl} target="_blank" rel="noreferrer">
            Open generated Drive folder
          </a>
          <div className="result-grid">
            <div>
              <span>Generated files</span>
              <strong>{result.files.length}</strong>
            </div>
            <div>
              <span>Status</span>
              <strong>{result.status}</strong>
            </div>
            <div>
              <span>Next step</span>
              <strong>Open NotebookLM and import these Drive files</strong>
            </div>
          </div>
          <details>
            <summary>Technical details</summary>
            <pre>{JSON.stringify(result, null, 2)}</pre>
          </details>
        </div>
      ) : null}

      <details className="capability-details">
        <summary>Capabilities</summary>
        <p>{capabilityText}</p>
      </details>
    </section>
  );
}
