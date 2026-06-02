import assert from "node:assert/strict";
import { downloadEligiblePdfs } from "../src/services/pdfDownloader";
import type { NormalizedPaperRecord } from "../src/services/sources/types";

export async function runPdfDownloaderTests() {
  const papers: NormalizedPaperRecord[] = [
    {
      document_type: "paper",
      title: "Eligible OA Paper",
      identifier: "10.1234/eligible",
      doi: "10.1234/eligible",
      openalex_id: null,
      authors_or_inventors: "Author A",
      assignee: null,
      year: 2024,
      source: "openalex",
      source_url: "https://example.org/oa",
      doi_url: "https://doi.org/10.1234/oa",
      abstract: null,
      oa_status: "gold",
      is_oa: true,
      pdf_url: null,
      download_status: "metadata_only",
      rights_status: "open_access_metadata",
      requires_user_authentication: false,
      notebooklm_ready: true,
      simulated: false,
      error: null,
      eligible_for_pdf_download: true,
      unpaywall_best_pdf_url: "https://example.org/eligible.pdf"
    },
    {
      document_type: "paper",
      title: "Closed Paper",
      identifier: "10.1234/closed",
      doi: "10.1234/closed",
      openalex_id: null,
      authors_or_inventors: "Author B",
      assignee: null,
      year: 2024,
      source: "openalex",
      source_url: "https://example.org/closed",
      doi_url: "https://doi.org/10.1234/closed",
      abstract: null,
      oa_status: "closed",
      is_oa: false,
      pdf_url: null,
      download_status: "metadata_only",
      rights_status: "closed_or_unknown_metadata",
      requires_user_authentication: true,
      notebooklm_ready: true,
      simulated: false,
      error: null,
      eligible_for_pdf_download: false,
      unpaywall_best_pdf_url: undefined
    },
    {
      document_type: "paper",
      title: "HTML Response Paper",
      identifier: "10.1234/html",
      doi: "10.1234/html",
      openalex_id: null,
      authors_or_inventors: "Author C",
      assignee: null,
      year: 2024,
      source: "openalex",
      source_url: "https://example.org/html",
      doi_url: "https://doi.org/10.1234/html",
      abstract: null,
      oa_status: "gold",
      is_oa: true,
      pdf_url: null,
      download_status: "metadata_only",
      rights_status: "open_access_metadata",
      requires_user_authentication: false,
      notebooklm_ready: true,
      simulated: false,
      error: null,
      eligible_for_pdf_download: true,
      unpaywall_best_pdf_url: "https://example.org/landing-page"
    }
  ];

  const originalFetch = global.fetch;
  global.fetch = async (url: string | URL | Request) => {
    const urlString = url.toString();
    if (urlString.includes("eligible.pdf")) {
      const content = Buffer.from("%PDF-1.4\n1 0 obj\n...");
      return {
        ok: true,
        headers: new Headers({ "content-type": "application/pdf" }),
        arrayBuffer: async () => {
          const ab = new ArrayBuffer(content.length);
          const view = new Uint8Array(ab);
          view.set(content);
          return ab;
        }
      } as Response;
    } else if (urlString.includes("landing-page")) {
      const content = Buffer.from("<html>Paywall</html>");
      return {
        ok: true,
        headers: new Headers({ "content-type": "text/html" }),
        arrayBuffer: async () => {
          const ab = new ArrayBuffer(content.length);
          const view = new Uint8Array(ab);
          view.set(content);
          return ab;
        }
      } as Response;
    }
    return { ok: false, status: 404 } as Response;
  };

  try {
    // Test disabled
    const disabledResult = await downloadEligiblePdfs(
      papers.map((p) => ({ ...p })),
      false
    );
    assert.equal(disabledResult.downloadedCount, 0);
    assert.equal(disabledResult.skippedCount, 3);

    // Test enabled
    const papersForEnabled = papers.map((p) => ({ ...p }));
    const result = await downloadEligiblePdfs(papersForEnabled, true);

    assert.equal(result.downloadedCount, 1);
    assert.equal(result.failedCount, 1);
    assert.equal(result.skippedCount, 1);

    const eligible = papersForEnabled.find((p) => p.identifier === "10.1234/eligible");
    assert.equal(eligible?.download_status, "downloaded");
    assert.ok(eligible?.pdf_url?.includes("10.1234_eligible.pdf"));
    assert.equal(eligible?.notebooklm_ready, true);

    const htmlPaper = papersForEnabled.find((p) => p.identifier === "10.1234/html");
    assert.equal(htmlPaper?.download_status, "failed");
    assert.match(htmlPaper?.error || "", /Invalid content type/);
    assert.equal(htmlPaper?.notebooklm_ready, false);

    assert.equal(result.failedRecords.length, 1);
    assert.equal(result.failedRecords[0].title, "HTML Response Paper");
  } finally {
    global.fetch = originalFetch;
  }
}
