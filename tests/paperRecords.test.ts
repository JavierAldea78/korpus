import assert from "node:assert/strict";
import {
  createPaperManifestRecord,
  dedupePaperRecords,
  normalizeDoi,
  renderPaperRecordsMarkdown
} from "../src/services/paperRecords";
import type { NormalizedPaperRecord } from "../src/services/sources/types";

function paper(overrides: Partial<NormalizedPaperRecord>): NormalizedPaperRecord {
  return {
    document_type: "paper",
    title: "Solid-state fermentation of brewer's spent grain",
    identifier: "10.1234/example",
    doi: "10.1234/example",
    openalex_id: "https://openalex.org/W123",
    authors_or_inventors: "Alice Researcher",
    assignee: null,
    year: 2024,
    source: "openalex",
    source_url: "https://openalex.org/W123",
    doi_url: "https://doi.org/10.1234/example",
    abstract: "A metadata abstract.",
    oa_status: "green",
    is_oa: true,
    pdf_url: null,
    download_status: "metadata_only",
    rights_status: "open_access_metadata",
    requires_user_authentication: false,
    notebooklm_ready: false,
    simulated: false,
    error: null,
    ...overrides
  };
}

export function runPaperRecordsTests() {
  assert.equal(normalizeDoi("https://doi.org/10.1234/Example"), "10.1234/example");
  assert.equal(normalizeDoi("doi: 10.5555/ABC"), "10.5555/abc");

  const dedupedByDoi = dedupePaperRecords([
    paper({ doi: "https://doi.org/10.1234/example" }),
    paper({ doi: "10.1234/EXAMPLE", openalex_id: "https://openalex.org/W999" })
  ]);

  assert.equal(dedupedByDoi.length, 1);

  const dedupedByTitle = dedupePaperRecords([
    paper({ doi: null, identifier: null, openalex_id: null, title: "Spent grain fermentation!" }),
    paper({ doi: null, identifier: null, openalex_id: null, title: "spent   grain fermentation" })
  ]);

  assert.equal(dedupedByTitle.length, 1);

  const manifestRecord = createPaperManifestRecord("run-1", paper({}));
  assert.equal(manifestRecord.korpus_run_id, "run-1");
  assert.equal(manifestRecord.document_type, "paper");
  assert.equal(manifestRecord.download_status, "metadata_only");
  assert.equal(manifestRecord.drive_file_id, "");

  const markdown = renderPaperRecordsMarkdown([paper({})]);
  assert.match(markdown, /PDF downloaded: no/);
  assert.match(markdown, /Solid-state fermentation of brewer's spent grain/);
  assert.match(markdown, /Unpaywall OA status: not resolved/);
  assert.match(markdown, /Note: PDF was not downloaded or download failed/);
}
