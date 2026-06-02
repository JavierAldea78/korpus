import assert from "node:assert/strict";
import { createGeneratedAssetRecord, buildManifestCsv, buildManifestJson } from "../src/services/manifest";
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
  key: "readme",
  fileName: "README_corpus.md",
  relativePath: "00_README/README_corpus.md",
  folderKey: "readme",
  mimeType: "text/markdown",
  content: "# Test",
  notebooklmReady: true,
  driveFileId: "file123",
  driveUrl: "https://drive.google.com/file/d/file123/view"
};

const uploadedManifestFile: UploadedCorpusFile = {
  key: "manifest_csv",
  fileName: "manifest.csv",
  relativePath: "01_MANIFEST/manifest.csv",
  folderKey: "manifest",
  mimeType: "text/csv",
  content: "manifest",
  notebooklmReady: true,
  driveFileId: "manifest123",
  driveUrl: "https://drive.google.com/file/d/manifest123/view"
};

export function runManifestTests() {
  const record = createGeneratedAssetRecord(context, uploadedFile);

  assert.equal(record.source, "korpus_generated");
  assert.equal(record.simulated, false);
  assert.equal(record.rights_status, "generated_by_user_request");
  assert.equal(record.drive_file_id, "file123");

  const csv = buildManifestCsv([record]);

  assert.match(csv, /korpus_run_id,document_type,title,identifier/);
  assert.match(csv, /requires_user_authentication,simulated,error/);

  const manifestRecord = createGeneratedAssetRecord(context, uploadedManifestFile);
  const rightsReport = createRightsReport([record, manifestRecord]);
  const manifest = buildManifestJson(
    context,
    [uploadedFile, uploadedManifestFile],
    [record, manifestRecord],
    rightsReport
  );

  assert.equal(manifest.original_query, "test query");
  assert.equal(manifest.generated_files.length, 2);
  assert.equal(manifest.generated_files.some((file) => file.file_name === "manifest.csv"), true);
  assert.equal(manifest.records.some((manifestRecord) => manifestRecord.title === "manifest.csv"), true);
  assert.equal(manifest.source_counts.live_literature_results, 0);
  assert.equal(manifest.drive.run_folder_id, "run");
}
