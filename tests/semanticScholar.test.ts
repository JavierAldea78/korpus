import assert from "node:assert/strict";
import { buildManifestCsv } from "../src/services/manifest";
import {
  createPaperManifestRecord,
  dedupePaperRecords,
  renderPaperRecordsMarkdown
} from "../src/services/paperRecords";
import {
  normalizeSemanticScholarPaper,
  searchSemanticScholarPapers,
  SemanticScholarRequestScheduler
} from "../src/services/sources/semanticScholar";
import type { NormalizedPaperRecord } from "../src/services/sources/types";

function openAlexPaper(overrides: Partial<NormalizedPaperRecord> = {}): NormalizedPaperRecord {
  return {
    document_type: "paper",
    title: "Solid state fermentation of brewer spent grain",
    identifier: "10.1234/bsg",
    doi: "10.1234/bsg",
    openalex_id: "https://openalex.org/W123",
    authors_or_inventors: "Alice Researcher",
    assignee: null,
    year: 2024,
    source: "openalex",
    source_url: "https://openalex.org/W123",
    doi_url: "https://doi.org/10.1234/bsg",
    abstract: null,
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

export async function runSemanticScholarTests() {
  const semanticRecord = normalizeSemanticScholarPaper({
    paperId: "S2P123",
    externalIds: {
      DOI: "https://doi.org/10.1234/BSG"
    },
    title: "Solid state fermentation of brewer spent grain",
    abstract: "Semantic Scholar abstract.",
    year: 2024,
    authors: [{ name: "Alice Researcher" }, { name: "Bob Scientist" }],
    venue: "Fermentation Journal",
    publicationDate: "2024-04-01",
    url: "https://www.semanticscholar.org/paper/S2P123",
    openAccessPdf: {
      url: "https://example.org/not-downloaded.pdf",
      status: "GREEN"
    },
    fieldsOfStudy: ["Biology", "Engineering"],
    citationCount: 12,
    influentialCitationCount: 3
  });

  assert.ok(semanticRecord);
  assert.equal(semanticRecord.source, "semantic_scholar");
  assert.equal(semanticRecord.doi, "10.1234/bsg");
  assert.equal(semanticRecord.semantic_scholar_id, "S2P123");
  assert.equal(semanticRecord.citation_count, 12);
  assert.equal(semanticRecord.influential_citation_count, 3);
  assert.equal(semanticRecord.venue, "Fermentation Journal");
  assert.equal(semanticRecord.fields_of_study, "Biology; Engineering");
  assert.equal(semanticRecord.pdf_url, null);
  assert.equal(semanticRecord.download_status, "metadata_only");
  assert.equal(semanticRecord.rights_status, "metadata_only");
  assert.equal(semanticRecord.simulated, false);

  const mergedByDoi = dedupePaperRecords([openAlexPaper(), semanticRecord]);
  assert.equal(mergedByDoi.length, 1);
  assert.equal(mergedByDoi[0].source, "openalex");
  assert.equal(mergedByDoi[0].semantic_scholar_id, "S2P123");
  assert.equal(mergedByDoi[0].citation_count, 12);

  const titleFallback = dedupePaperRecords([
    openAlexPaper({ doi: null, identifier: null, title: "Spent grain fermentation" }),
    {
      ...semanticRecord,
      doi: null,
      identifier: "S2P999",
      title: "spent   grain fermentation",
      semantic_scholar_id: "S2P999"
    }
  ]);
  assert.equal(titleFallback.length, 1);
  assert.equal(titleFallback[0].semantic_scholar_id, "S2P999");

  const markdown = renderPaperRecordsMarkdown(mergedByDoi);
  assert.match(markdown, /Semantic Scholar URL/);
  assert.match(markdown, /Citation count: 12/);
  assert.match(markdown, /Influential citation count: 3/);
  assert.match(markdown, /Fields of study: Biology; Engineering/);

  const manifestRecord = createPaperManifestRecord("run-1", mergedByDoi[0]);
  const manifestCsv = buildManifestCsv([manifestRecord]);
  assert.match(manifestCsv, /semantic_scholar_id/);
  assert.match(manifestCsv, /S2P123/);
  assert.match(manifestCsv, /Fermentation Journal/);

  const disabled = await searchSemanticScholarPapers({
    query: "test",
    expandedQueries: ["test"],
    limit: 10,
    enabled: false
  });
  assert.equal(disabled.status, "DISABLED");
  assert.equal(disabled.records.length, 0);

  const missingKey = await searchSemanticScholarPapers({
    query: "test",
    expandedQueries: ["test"],
    limit: 10,
    enabled: true
  });
  // Status can be SUCCESS, PARTIAL or FAILED depending on network, but should not be DISABLED_WITH_WARNING
  assert.notEqual(missingKey.status, "DISABLED_WITH_WARNING");
  assert.equal(missingKey.warnings.length, 1);
  assert.match(missingKey.warnings[0], /SEMANTIC_SCHOLAR_API_KEY is not set/);

  const scheduler = new SemanticScholarRequestScheduler(5);
  const startedAt: number[] = [];
  await Promise.all([
    scheduler.schedule(async () => {
      startedAt.push(Date.now());
      return "first";
    }),
    scheduler.schedule(async () => {
      startedAt.push(Date.now());
      return "second";
    }),
    scheduler.schedule(async () => {
      startedAt.push(Date.now());
      return "third";
    })
  ]);

  assert.equal(startedAt.length, 3);
  assert.ok(startedAt[1] - startedAt[0] >= 4);
  assert.ok(startedAt[2] - startedAt[1] >= 4);
}
