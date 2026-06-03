import assert from "node:assert/strict";
import { resolveUnpaywallForPapers } from "../src/services/sources/unpaywall";
import type { NormalizedPaperRecord } from "../src/services/sources/types";

export async function runUnpaywallTests() {
  // Mock papers
  const papers: NormalizedPaperRecord[] = [
    {
      document_type: "paper",
      title: "OA Paper with DOI",
      identifier: "10.1234/oa",
      doi: "10.1234/oa",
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
      error: null
    },
    {
      document_type: "paper",
      title: "Closed Paper with DOI",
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
      error: null
    },
    {
      document_type: "paper",
      title: "Paper without DOI",
      identifier: "no-doi",
      doi: null,
      openalex_id: "W123",
      authors_or_inventors: "Author C",
      assignee: null,
      year: 2024,
      source: "openalex",
      source_url: "https://example.org/nodoi",
      doi_url: null,
      abstract: null,
      oa_status: "unknown",
      is_oa: null,
      pdf_url: null,
      download_status: "metadata_only",
      rights_status: "closed_or_unknown_metadata",
      requires_user_authentication: true,
      notebooklm_ready: true,
      simulated: false,
      error: null
    },
    {
      document_type: "paper",
      title: "Paper with 404 DOI",
      identifier: "10.5555/244522.244865",
      doi: "10.5555/244522.244865",
      openalex_id: null,
      authors_or_inventors: "Author D",
      assignee: null,
      year: 2024,
      source: "openalex",
      source_url: "https://example.org/404",
      doi_url: "https://doi.org/10.5555/244522.244865",
      abstract: null,
      oa_status: "unknown",
      is_oa: false,
      pdf_url: null,
      download_status: "metadata_only",
      rights_status: "closed_or_unknown_metadata",
      requires_user_authentication: true,
      notebooklm_ready: true,
      simulated: false,
      error: null
    }
  ];

  // Mock global fetch
  const originalFetch = global.fetch;
  global.fetch = async (url: string | URL | Request) => {
    const urlString = url.toString();
    if (urlString.includes("10.1234%2Foa")) {
      return {
        ok: true,
        json: async () => ({
          is_oa: true,
          oa_status: "gold",
          best_oa_location: {
            url_for_pdf: "https://example.org/oa.pdf",
            host_type: "publisher",
            license: "cc-by",
            evidence: "oa journal",
            repository_institution: null
          }
        })
      } as Response;
    } else if (urlString.includes("10.1234%2Fclosed")) {
      return {
        ok: true,
        json: async () => ({
          is_oa: false,
          oa_status: "closed",
          best_oa_location: null
        })
      } as Response;
    } else if (urlString.includes("10.5555%2F244522.244865")) {
      return {
        ok: false,
        status: 404,
        statusText: "Not Found"
      } as Response;
    }
    return { ok: false, status: 500, statusText: "Internal Server Error" } as Response;
  };

  try {
    // Test disabled
    const disabledResult = await resolveUnpaywallForPapers({
      papers,
      email: "test@example.com",
      enabled: false
    });
    assert.equal(disabledResult.status, "DISABLED");
    assert.equal(disabledResult.recordsChecked, 0);

    // Test missing email
    const missingEmailResult = await resolveUnpaywallForPapers({
      papers,
      enabled: true
    });
    assert.equal(missingEmailResult.status, "DISABLED_WITH_WARNING");
    assert.equal(missingEmailResult.warnings.length, 1);

    // Test full resolution
    const result = await resolveUnpaywallForPapers({
      papers,
      email: "test@example.com",
      enabled: true
    });

    assert.equal(result.status, "SUCCESS");
    assert.equal(result.recordsChecked, 3);
    assert.equal(result.skippedNoDoiCount, 1);
    assert.equal(result.oaConfirmedCount, 1);
    assert.equal(result.eligibleForDownloadCount, 1);
    assert.equal(result.requiresAuthenticationCount, 2);

    // Check individual records
    const oaPaper = papers.find((p) => p.doi === "10.1234/oa");
    assert.equal(oaPaper?.unpaywall_is_oa, true);
    assert.equal(oaPaper?.unpaywall_oa_status, "gold");
    assert.equal(oaPaper?.unpaywall_best_pdf_url, "https://example.org/oa.pdf");
    assert.equal(oaPaper?.eligible_for_pdf_download, true);
    assert.equal(oaPaper?.requires_user_authentication, false);

    const closedPaper = papers.find((p) => p.doi === "10.1234/closed");
    assert.equal(closedPaper?.unpaywall_is_oa, false);
    assert.equal(closedPaper?.unpaywall_oa_status, "closed");
    assert.equal(closedPaper?.eligible_for_pdf_download, false);
    assert.equal(closedPaper?.requires_user_authentication, true);

    const notFoundPaper = papers.find((p) => p.doi === "10.5555/244522.244865");
    assert.equal(notFoundPaper?.unpaywall_oa_status, "NOT_FOUND");
    assert.equal(notFoundPaper?.eligible_for_pdf_download, false);
    assert.equal(notFoundPaper?.download_status, "metadata_only");
    assert.equal(notFoundPaper?.rights_status, "closed_or_unknown_metadata");
    assert.equal(notFoundPaper?.requires_user_authentication, true);

    const noDoiPaper = papers.find((p) => p.identifier === "no-doi");
    assert.equal(noDoiPaper?.unpaywall_is_oa, undefined);
  } finally {
    global.fetch = originalFetch;
  }
}
