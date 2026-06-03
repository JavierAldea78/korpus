import assert from "node:assert/strict";
import { createGeneratedAssetRecord } from "../src/services/manifest";
import { createRightsReport } from "../src/services/rights";
import type { CorpusRunContext, UploadedCorpusFile } from "../src/services/types";

const context: CorpusRunContext = {
  runId: "korpus_test",
  query: "test query",
  querySlug: "test_query",
  timestamp: "2026-06-01T09:00:00.000Z",
  timestampFolderName: "20260601T090000Z",
  expandedQueries: ["test query"],
  folderStructure: {
    root: { id: "root", name: "Korpus", url: "https://drive.google.com/drive/folders/root" },
    query: { id: "query", name: "test_query", url: "https://drive.google.com/drive/folders/query" },
    run: { id: "run", name: "20260601T090000Z", url: "https://drive.google.com/drive/folders/run" },
    folders: {
      readme: { id: "readme", name: "00_README", url: "https://drive.google.com/drive/folders/readme" },
      manifest: { id: "manifest", name: "01_MANIFEST", url: "https://drive.google.com/drive/folders/manifest" },
      papersOpenAccess: { id: "oa", name: "02_PAPERS_OA", url: "https://drive.google.com/drive/folders/oa" },
      papersMetadataOnly: {
        id: "metadata",
        name: "03_PAPERS_METADATA_ONLY",
        url: "https://drive.google.com/drive/folders/metadata"
      },
      patents: { id: "patents", name: "04_PATENTS", url: "https://drive.google.com/drive/folders/patents" },
      briefing: { id: "briefing", name: "05_BRIEFING", url: "https://drive.google.com/drive/folders/briefing" }
    }
  }
};

const uploadedFile: UploadedCorpusFile = {
  key: "summary",
  fileName: "corpus_summary.md",
  relativePath: "05_BRIEFING/corpus_summary.md",
  folderKey: "briefing",
  mimeType: "text/markdown",
  content: "# Summary",
  notebooklmReady: true,
  driveFileId: "summary123",
  driveUrl: "https://drive.google.com/file/d/summary123/view"
};

export function runRightsTests() {
  const record = createGeneratedAssetRecord(context, uploadedFile);
  const report = createRightsReport([record]);

  assert.equal(report.downloaded_count, 0);
  assert.equal(report.metadata_only_count, 0);
  assert.equal(report.closed_access_count, 0);
  assert.equal(report.generated_asset_count, 1);

  // Test with Unpaywall summary
  const reportWithSummary = createRightsReport([record], {
    liveSearchEnabled: true,
    oaResolutionEnabled: true,
    pdfDownloadEnabled: false,
    openalexStatus: "SUCCESS",
    semanticScholarEnabled: true,
    semanticScholarStatus: "SUCCESS",
    semanticScholarRecordsFound: 1,
    semanticScholarRecordsMerged: 1,
    semanticScholarErrorsCount: 0,
    semanticScholarRateLimitPolicy: "1 request every 1200ms, no parallel requests",
    unpaywallStatus: "SUCCESS",
    openalexRawCount: 1,
    crossrefRawCount: 0,
    unpaywallRecordsChecked: 1,
    unpaywallOaConfirmedCount: 1,
    unpaywallEligibleForDownloadCount: 1,
    pdfDownloadedCount: 1,
    pdfFailedCount: 0,
    papersFound: 1,
    papersDeduplicated: 1,
    metadataOnlyCount: 1,
    oaMetadataCount: 1,
    closedOrUnknownMetadataCount: 0,
    requiresAuthenticationCount: 0,
    skippedNoDoiCount: 0,
    unpaywallErrorsCount: 0,
    sourceErrors: [],
    sourceWarnings: [],
    failedDownloads: []
  });

  assert.equal(reportWithSummary.oa_resolution_enabled, true);
  assert.equal(reportWithSummary.unpaywall_status, "SUCCESS");
  assert.equal(reportWithSummary.semantic_scholar_enabled, true);
  assert.equal(reportWithSummary.semantic_scholar_records_merged, 1);
  assert.equal(reportWithSummary.unpaywall_records_checked, 1);
  assert.equal(reportWithSummary.eligible_for_pdf_download_count, 1);
  assert.equal(reportWithSummary.pdf_downloaded_count, 1);
}
