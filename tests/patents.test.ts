import assert from "node:assert/strict";
import { buildManifestCsv, buildManifestJson } from "../src/services/manifest";
import {
  createPatentManifestRecord,
  dedupePatentRecords,
  renderPatentRecordsCsv,
  renderPatentRecordsMarkdown,
  summarizeTopPatentAssignees
} from "../src/services/patentRecords";
import { createRightsReport } from "../src/services/rights";
import { createPatentSearchSummary } from "../src/services/sourceSummary";
import { normalizePatentsViewPatent, searchPatentMetadata } from "../src/services/sources/patentsview";
import type { PatentSourceResult } from "../src/services/sources/types";
import type { CorpusRunContext } from "../src/services/types";

const context: CorpusRunContext = {
  runId: "korpus_patent_test",
  query: "solid state fermentation brewer's spent grain",
  querySlug: "solid_state_fermentation_brewers_spent_grain",
  timestamp: "2026-06-01T09:00:00.000Z",
  timestampFolderName: "20260601T090000Z",
  expandedQueries: ["solid state fermentation brewer's spent grain", "BSG"],
  folderStructure: {
    root: { id: "root", name: "Korpus", url: "https://drive.google.com/drive/folders/root" },
    query: { id: "query", name: "query", url: "https://drive.google.com/drive/folders/query" },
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

const samplePatent = {
  patent_id: "11223344",
  patent_title: "Solid state fermentation of brewer spent grain",
  patent_date: "2024-03-12",
  patent_year: 2024,
  patent_abstract: "A method for fermenting brewer spent grain with filamentous fungi.",
  inventors: [
    {
      inventor_name_first: "Ana",
      inventor_name_last: "Garcia"
    }
  ],
  assignees: [
    {
      assignee_organization: "Example Fermentation Inc."
    }
  ],
  cpc_current: [
    {
      cpc_group_id: "C12P"
    }
  ]
};

export async function runPatentTests() {
  const normalized = normalizePatentsViewPatent(samplePatent);

  assert.ok(normalized);
  assert.equal(normalized.document_type, "patent");
  assert.equal(normalized.identifier, "11223344");
  assert.equal(normalized.patent_number, "11223344");
  assert.equal(normalized.authors_or_inventors, "Ana Garcia");
  assert.equal(normalized.assignee, "Example Fermentation Inc.");
  assert.equal(normalized.year, 2024);
  assert.equal(normalized.publication_date, "2024-03-12");
  assert.equal(normalized.rights_status, "public_patent_metadata");
  assert.equal(normalized.download_status, "metadata_only");
  assert.equal(normalized.notebooklm_ready, false);
  assert.equal(normalized.simulated, false);
  assert.match(normalized.source_url, /11223344/);

  const duplicateByIdentifier = normalizePatentsViewPatent({
    ...samplePatent,
    patent_title: "Different title"
  });
  const duplicateByTitle = normalizePatentsViewPatent({
    ...samplePatent,
    patent_id: "99887766"
  });
  const deduped = dedupePatentRecords([
    normalized,
    duplicateByIdentifier!,
    duplicateByTitle!
  ]);

  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].identifier, "11223344");

  const titleOnlyRecords = dedupePatentRecords([
    { ...normalized, identifier: "", patent_number: null },
    { ...normalized, identifier: "", patent_number: null }
  ]);
  assert.equal(titleOnlyRecords.length, 1);

  const markdown = renderPatentRecordsMarkdown([normalized]);
  assert.match(markdown, /# Patent records/);
  assert.match(markdown, /metadata-only patent record; patent PDF not downloaded/);
  assert.match(markdown, /Solid state fermentation of brewer spent grain/);

  const csv = renderPatentRecordsCsv([normalized]);
  assert.match(csv, /document_type,title,identifier,patent_number/);
  assert.match(csv, /11223344/);

  const manifestRecord = createPatentManifestRecord(context.runId, normalized);
  assert.equal(manifestRecord.document_type, "patent");
  assert.equal(manifestRecord.rights_status, "public_patent_metadata");
  assert.equal(manifestRecord.oa_status, "");
  assert.equal(manifestRecord.pdf_url, "");

  const manifestCsv = buildManifestCsv([manifestRecord]);
  assert.match(manifestCsv, /public_patent_metadata/);

  const patentResult: PatentSourceResult = {
    source: "patentsview",
    status: "SUCCESS",
    records: [normalized],
    warnings: [],
    errors: [],
    rawCount: 1
  };
  const patentSummary = createPatentSearchSummary({
    patentSearchEnabled: true,
    patentResult,
    dedupedRecords: [normalized],
    topAssignees: summarizeTopPatentAssignees([normalized])
  });
  const rightsReport = createRightsReport([manifestRecord], undefined, patentSummary);
  assert.equal(rightsReport.patent_search_enabled, true);
  assert.equal(rightsReport.patent_source_status, "SUCCESS");
  assert.equal(rightsReport.patent_records_found_count, 1);
  assert.equal(rightsReport.patent_metadata_only_count, 1);
  assert.equal(rightsReport.patent_errors_count, 0);

  const manifestJson = buildManifestJson(
    context,
    [],
    [manifestRecord],
    rightsReport,
    [],
    null,
    [normalized],
    patentSummary
  );
  assert.equal(manifestJson.source_counts.patents, 1);
  assert.equal(manifestJson.patent_records.length, 1);

  const disabled = await searchPatentMetadata({
    query: "test",
    expandedQueries: ["test"],
    limit: 10,
    enabled: false
  });
  assert.equal(disabled.status, "DISABLED");
  assert.equal(disabled.records.length, 0);
}
