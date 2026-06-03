"use client";

import { FormEvent, useMemo, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import type { KorpusCapabilities } from "@/lib/env";

type BuildStatus = "idle" | "building" | "success" | "error";
type RunStatus = "PENDING" | "RUNNING" | "SUCCESS" | "FAILED";

type GeneratedFileRecord = {
  name: string;
  driveFileId?: string;
  driveUrl?: string;
  mimeType: string;
  category: string;
  notebooklmReady: boolean;
};

type BuildResult = {
  runId: string;
  status: RunStatus;
  driveFolderId: string | null;
  driveFolderUrl: string | null;
  reused: boolean;
  files: GeneratedFileRecord[];
  error?: string | null;
  warnings: string[];
  papersFound: number;
  papersDeduplicated: number;
  semanticScholarStatus: string;
  semanticScholarRecordsFound: number;
  semanticScholarRecordsMerged: number;
  pdfDownloadedCount: number;
  pdfFailedCount: number;
  metadataOnlyCount: number;
  oaMetadataCount: number;
  closedOrUnknownCount: number;
  requiresAuthenticationCount: number;
  patentsFound: number;
  patentMetadataOnlyCount: number;
  patentSourceWarnings: string[];
  sourceErrors: string[];
};

type RunStatusResponse = {
  runId: string;
  status: RunStatus;
  driveFolderId?: string;
  driveFolderUrl?: string;
  filesCreated: GeneratedFileRecord[];
  error?: string;
  warnings: string[];
  papersFound: number;
  papersDeduplicated: number;
  semanticScholarStatus: string;
  semanticScholarRecordsFound: number;
  semanticScholarRecordsMerged: number;
  pdfDownloadedCount: number;
  pdfFailedCount: number;
  metadataOnlyCount: number;
  oaMetadataCount: number;
  closedOrUnknownCount: number;
  requiresAuthenticationCount: number;
  patentsFound: number;
  patentMetadataOnlyCount: number;
  patentSourceWarnings: string[];
  sourceErrors: string[];
};

type BuildError = {
  code?: string;
  error: string;
  runId?: string;
  status?: RunStatus;
  driveFolderId?: string | null;
  driveFolderUrl?: string | null;
  files?: GeneratedFileRecord[];
  warnings?: string[];
  papersFound?: number;
  papersDeduplicated?: number;
  semanticScholarStatus?: string;
  semanticScholarRecordsFound?: number;
  semanticScholarRecordsMerged?: number;
  pdfDownloadedCount?: number;
  pdfFailedCount?: number;
  metadataOnlyCount?: number;
  oaMetadataCount?: number;
  closedOrUnknownCount?: number;
  requiresAuthenticationCount?: number;
  patentsFound?: number;
  patentMetadataOnlyCount?: number;
  patentSourceWarnings?: string[];
  sourceErrors?: string[];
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
  const [forceNew, setForceNew] = useState(false);
  const [status, setStatus] = useState<BuildStatus>("idle");
  const [result, setResult] = useState<BuildResult | null>(null);
  const [error, setError] = useState<BuildError | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const signedIn = sessionStatus === "authenticated";
  const canSubmit = googleAuthConfigured && signedIn && status !== "building" && query.trim().length > 0;

  const capabilityText = useMemo(() => {
    const states = [
      `Live search: ${capabilities.liveSearchEnabled ? "on" : "off"}`,
      `Semantic Scholar: ${capabilities.semanticScholarEnabled ? "on" : "off"}`,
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
          query,
          forceNew
        })
      });

      const payload = (await response.json()) as BuildResult | BuildError;

      if (!response.ok) {
        if ("runId" in payload && payload.runId) {
          setResult({
            runId: payload.runId,
            status: payload.status ?? "FAILED",
            driveFolderId: payload.driveFolderId ?? null,
            driveFolderUrl: payload.driveFolderUrl ?? null,
            reused: false,
            files: payload.files ?? [],
            error: payload.error,
            warnings: payload.warnings ?? [],
            papersFound: payload.papersFound ?? 0,
            papersDeduplicated: payload.papersDeduplicated ?? 0,
            semanticScholarStatus: payload.semanticScholarStatus ?? "DISABLED",
            semanticScholarRecordsFound: payload.semanticScholarRecordsFound ?? 0,
            semanticScholarRecordsMerged: payload.semanticScholarRecordsMerged ?? 0,
            pdfDownloadedCount: payload.pdfDownloadedCount ?? 0,
            pdfFailedCount: payload.pdfFailedCount ?? 0,
            metadataOnlyCount: payload.metadataOnlyCount ?? 0,
            oaMetadataCount: payload.oaMetadataCount ?? 0,
            closedOrUnknownCount: payload.closedOrUnknownCount ?? 0,
            requiresAuthenticationCount: payload.requiresAuthenticationCount ?? 0,
            patentsFound: payload.patentsFound ?? 0,
            patentMetadataOnlyCount: payload.patentMetadataOnlyCount ?? 0,
            patentSourceWarnings: payload.patentSourceWarnings ?? [],
            sourceErrors: payload.sourceErrors ?? []
          });
        }

        throw payload;
      }

      setResult(payload as BuildResult);
      setStatus((payload as BuildResult).status === "FAILED" ? "error" : "success");
    } catch (caughtError) {
      const parsedError = caughtError as Partial<BuildError>;
      setError({
        code: parsedError.code,
        error: parsedError.error || "Corpus generation failed."
      });
      setStatus("error");
    }
  }

  async function refreshStatus() {
    if (!result?.runId) {
      return;
    }

    setRefreshing(true);
    setError(null);

    try {
      const response = await fetch(`/api/corpus/${encodeURIComponent(result.runId)}/status`);
      const payload = (await response.json()) as RunStatusResponse | BuildError;

      if (!response.ok) {
        throw payload;
      }

      const run = payload as RunStatusResponse;
      setResult({
        runId: run.runId,
        status: run.status,
        driveFolderId: run.driveFolderId ?? null,
        driveFolderUrl: run.driveFolderUrl ?? null,
        reused: result.reused,
        files: run.filesCreated,
        error: run.error ?? null,
        warnings: run.warnings,
        papersFound: run.papersFound,
        papersDeduplicated: run.papersDeduplicated,
        semanticScholarStatus: run.semanticScholarStatus,
        semanticScholarRecordsFound: run.semanticScholarRecordsFound,
        semanticScholarRecordsMerged: run.semanticScholarRecordsMerged,
        pdfDownloadedCount: run.pdfDownloadedCount,
        pdfFailedCount: run.pdfFailedCount,
        metadataOnlyCount: run.metadataOnlyCount,
        oaMetadataCount: run.oaMetadataCount,
        closedOrUnknownCount: run.closedOrUnknownCount,
        requiresAuthenticationCount: run.requiresAuthenticationCount,
        patentsFound: run.patentsFound,
        patentMetadataOnlyCount: run.patentMetadataOnlyCount,
        patentSourceWarnings: run.patentSourceWarnings,
        sourceErrors: run.sourceErrors
      });
      setStatus(run.status === "FAILED" ? "error" : "success");
    } catch (caughtError) {
      const parsedError = caughtError as Partial<BuildError>;
      setError({
        code: parsedError.code,
        error: parsedError.error || "Run status refresh failed."
      });
    } finally {
      setRefreshing(false);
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
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={forceNew}
            onChange={(event) => setForceNew(event.target.checked)}
          />
          <span>Force a new run for this query</span>
        </label>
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
                  ? `Run status: ${result?.status ?? "SUCCESS"}.`
                  : `Run status: ${result?.status ?? "FAILED"}.`}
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
          <div className="result-heading">
            <div>
              <p className="label">Drive corpus</p>
              {result.driveFolderUrl ? (
                <a className="folder-link" href={result.driveFolderUrl} target="_blank" rel="noreferrer">
                  Open generated Drive folder
                </a>
              ) : (
                <p className="pending-link">Drive folder not available yet.</p>
              )}
            </div>
            <button className="button secondary" type="button" onClick={refreshStatus} disabled={refreshing}>
              {refreshing ? "Refreshing..." : "Refresh status"}
            </button>
          </div>
          {result.reused ? (
            <div className="notice neutral">Existing same-day run reused by idempotency.</div>
          ) : null}
          {result.status === "FAILED" && result.error ? (
            <div className="notice error">
              <strong>{result.error}</strong>
            </div>
          ) : null}
          <div className="result-grid">
            <div>
              <span>Generated files</span>
              <strong>{result.files.length}</strong>
            </div>
            <div>
              <span>Papers found</span>
              <strong>{result.papersFound}</strong>
            </div>
            <div>
              <span>Deduplicated</span>
              <strong>{result.papersDeduplicated}</strong>
            </div>
            <div>
              <span>Semantic Scholar</span>
              <strong>{result.semanticScholarStatus}</strong>
            </div>
            <div>
              <span>Semantic found</span>
              <strong>{result.semanticScholarRecordsFound}</strong>
            </div>
            <div>
              <span>Semantic merged</span>
              <strong>{result.semanticScholarRecordsMerged}</strong>
            </div>
            <div>
              <span>OA PDFs downloaded</span>
              <strong>{result.pdfDownloadedCount}</strong>
            </div>
            <div>
              <span>PDF download failures</span>
              <strong>{result.pdfFailedCount}</strong>
            </div>
            <div>
              <span>Metadata-only</span>
              <strong>{result.metadataOnlyCount}</strong>
            </div>
            <div>
              <span>Patents found</span>
              <strong>{result.patentsFound}</strong>
            </div>
            <div>
              <span>Patent metadata-only</span>
              <strong>{result.patentMetadataOnlyCount}</strong>
            </div>
            <div>
              <span>Status</span>
              <strong>{result.status}</strong>
            </div>
            <div>
              <span>Reused</span>
              <strong>{result.reused ? "Yes" : "No"}</strong>
            </div>
            <div>
              <span>Next step</span>
              <strong>Open NotebookLM and import these Drive files</strong>
            </div>
          </div>
          {result.warnings.length > 0 || result.sourceErrors.length > 0 ? (
            <details>
              <summary>Source warnings</summary>
              <ul className="warning-list">
                {[...result.warnings, ...result.sourceErrors].map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </details>
          ) : null}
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
