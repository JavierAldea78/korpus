import type { KorpusCapabilities } from "../lib/env";
import type { CorpusFilePlan, CorpusRunContext, UploadedCorpusFile } from "./types";
import type { ManifestRecord } from "./manifest";
import { buildManifestCsv, buildManifestJson } from "./manifest";
import {
  renderFailedDownloadsCsv,
  renderPaperRecordsCsv,
  renderPaperRecordsMarkdown
} from "./paperRecords";
import { renderPatentRecordsCsv, renderPatentRecordsMarkdown } from "./patentRecords";
import { createRightsReport } from "./rights";
import type { PaperSearchSummary, PatentSearchSummary } from "./sourceSummary";
import type { NormalizedPaperRecord, NormalizedPatentRecord } from "./sources/types";

function cleanInlineText(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

function mdJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function createReadme(
  context: CorpusRunContext,
  summary?: PaperSearchSummary,
  patentSummary?: PatentSearchSummary
): string {
  const query = cleanInlineText(context.query);
  const warnings = [
    ...(summary?.sourceWarnings ?? []),
    ...(patentSummary?.patentSourceWarnings ?? [])
  ];
  const sourceWarning = warnings.length
    ? `\n## Source warnings\n\n${warnings.map((warning) => `- ${warning}`).join("\n")}\n`
    : "";

  return `# Korpus corpus: ${query}

Original query: ${query}

Generated timestamp: ${context.timestamp}

Korpus run ID: ${context.runId}

## Purpose

This folder contains a NotebookLM-ready corpus scaffold for the R&D question above. It is designed to help you start a traceable research notebook in Google Drive without inventing sources or mixing rights statuses.

## Rights warning

Korpus may include live paper metadata, Unpaywall OA resolution, legal OA PDF downloads when enabled, and patent metadata records when enabled. Patent PDFs, closed-access files, paywall bypass, and institutional authentication automation are not executed. Source records keep rights metadata in the manifest. Closed-access documents should remain metadata-only unless you have explicit rights to upload them.

## Use in NotebookLM

Open NotebookLM, create a new notebook, add sources from Google Drive, and select the generated Markdown, CSV, and JSON files in this Drive folder. Start with README_corpus.md, paper_records.md, patent_records.md, corpus_summary.md, manifest.csv, rights_report.json, and suggested_questions.md.
${sourceWarning}
`;
}

function createNotebookLmInstructions(context: CorpusRunContext): string {
  const query = cleanInlineText(context.query);

  return `# NotebookLM import instructions

Corpus query: ${query}

1. Open NotebookLM.
2. Create a new notebook.
3. Choose Add source.
4. Choose Google Drive.
5. Select the generated Korpus files from this Drive folder.
6. Suggested source groups:
   - Orientation: README_corpus.md and corpus_summary.md
   - Paper metadata: paper_records.md
   - Patent metadata: patent_records.md
   - Traceability: manifest.csv, manifest.json, and rights_report.json
   - Research planning: suggested_questions.md
7. Review NotebookLM source limits before adding future PDFs or large source sets.
8. Do not upload closed-access documents unless you have rights to use them in NotebookLM.
9. Patent PDFs are not downloaded in this milestone.

Korpus does not integrate directly with NotebookLM. Import is a manual Google Drive selection step.
`;
}

function createSuggestedQuestions(context: CorpusRunContext): string {
  const query = cleanInlineText(context.query);
  const questions = [
    `What are the main technical routes for evaluating ${query}?`,
    `Which organisms, substrates, process conditions, and target outputs should be compared first?`,
    `What evidence would distinguish mature industrial practice from early academic exploration?`,
    `Which process constraints are likely to affect scale-up, contamination control, moisture, aeration, and downstream handling?`,
    `What analytical endpoints should be tracked to judge yield, safety, quality, and reproducibility?`,
    `Which claims require primary-source evidence before they can support an R&D decision?`,
    `What are the likely regulatory, food safety, feed safety, or environmental considerations?`,
    `Where are there gaps between metadata-only records and documents that can legally be uploaded?`,
    `What search expansions should be used next, and which ones are likely to create noise?`,
    `What should be the next experimental or patent-landscape question after reviewing this corpus?`
  ];

  return `# Suggested NotebookLM questions

Use these questions after importing the generated Korpus files.

${questions.map((question, index) => `${index + 1}. ${question}`).join("\n")}
`;
}

function createCorpusSummary(
  context: CorpusRunContext,
  capabilities: KorpusCapabilities,
  summary?: PaperSearchSummary,
  patentSummary?: PatentSearchSummary
): string {
  const liveSearchNote = capabilities.liveSearchEnabled
    ? "Live paper metadata search was enabled. PDF download is not enabled in this milestone."
    : "No live literature search was executed.";

  const oaResolutionNote = capabilities.oaResolutionEnabled
    ? "Unpaywall OA resolution was enabled. Legal PDF candidates were identified but not downloaded."
    : "Unpaywall OA resolution was disabled.";

  const expandedQueries = context.expandedQueries.map((query) => `- ${query}`).join("\n");
  const counts = summary
    ? `- OpenAlex records found: ${summary.openalexRawCount}
- Crossref records found: ${summary.crossrefRawCount}
- Semantic Scholar records found: ${summary.semanticScholarRecordsFound}
- Semantic Scholar records merged: ${summary.semanticScholarRecordsMerged}
- Deduplicated paper records: ${summary.papersDeduplicated}
- Unpaywall records checked: ${summary.unpaywallRecordsChecked}
- Unpaywall OA confirmed: ${summary.unpaywallOaConfirmedCount}
- Legal PDF candidates: ${summary.unpaywallEligibleForDownloadCount}
- PDFs downloaded: ${summary.pdfDownloadedCount}
- Failed PDF downloads: ${summary.pdfFailedCount}
- Records requiring user authentication: ${summary.requiresAuthenticationCount}
- Metadata-only records: ${summary.metadataOnlyCount}
- OA metadata records: ${summary.oaMetadataCount}
- Closed/unknown metadata records: ${summary.closedOrUnknownMetadataCount}`
    : `- OpenAlex records found: 0
- Crossref records found: 0
- Semantic Scholar records found: 0
- Semantic Scholar records merged: 0
- Deduplicated paper records: 0
- Unpaywall records checked: 0
- Unpaywall OA confirmed: 0
- Legal PDF candidates: 0
- PDFs downloaded: 0
- Failed PDF downloads: 0
- Records requiring user authentication: 0
- Metadata-only records: 0
- OA metadata records: 0
- Closed/unknown metadata records: 0`;
  const warnings = summary?.sourceWarnings.length
    ? `\n## Source warnings\n\n${summary.sourceWarnings.map((warning) => `- ${warning}`).join("\n")}\n`
    : "";
  const sourceErrors = summary?.sourceErrors.length
    ? `\n## Source errors\n\n${summary.sourceErrors.map((error) => `- ${error}`).join("\n")}\n`
    : "";
  const patentWarnings = patentSummary?.patentSourceWarnings.length
    ? `\n## Patent source warnings\n\n${patentSummary.patentSourceWarnings.map((warning) => `- ${warning}`).join("\n")}\n`
    : "";
  const patentErrors = patentSummary?.patentSourceErrors.length
    ? `\n## Patent source errors\n\n${patentSummary.patentSourceErrors.map((error) => `- ${error}`).join("\n")}\n`
    : "";
  const topPatentAssignees = patentSummary?.topAssignees.length
    ? patentSummary.topAssignees.map((assignee) => `- ${assignee}`).join("\n")
    : "- No patent assignees available.";

  return `# Corpus summary

## What was generated

Korpus created a Google Drive corpus folder for:

${cleanInlineText(context.query)}

## Expanded queries

${expandedQueries}

## Search, OA Resolution, and PDF Download counts

${counts}

## Semantic Scholar metadata

- Semantic Scholar enabled: ${summary?.semanticScholarEnabled ? "yes" : "no"}
- Semantic Scholar status: ${summary?.semanticScholarStatus ?? "DISABLED"}
- Semantic Scholar records found: ${summary?.semanticScholarRecordsFound ?? 0}
- Semantic Scholar records merged: ${summary?.semanticScholarRecordsMerged ?? 0}
- Semantic Scholar source errors: ${summary?.semanticScholarErrorsCount ?? 0}
- Semantic Scholar rate limit policy: ${summary?.semanticScholarRateLimitPolicy ?? "1 request every 1200ms, no parallel requests"}

Semantic Scholar was used for metadata only. No PDFs were downloaded from Semantic Scholar in this milestone.

## Patent metadata

- Patent search enabled: ${patentSummary?.patentSearchEnabled ? "yes" : "no"}
- Patent source status: ${patentSummary?.patentSourceStatus ?? "DISABLED"}
- Patents found: ${patentSummary?.patentRecordsFoundCount ?? 0}
- Patent metadata-only records: ${patentSummary?.patentMetadataOnlyCount ?? 0}
- Patent source errors: ${patentSummary?.patentErrorsCount ?? 0}

Top assignees:

${topPatentAssignees}

Patent PDFs are not downloaded in this milestone.

Generated support files include a README, NotebookLM import instructions, suggested questions, paper metadata records when enabled, patent metadata records when enabled, manifest files, a rights report, and this summary.

## What is missing

This milestone adds patent metadata records but does not include patent PDFs, patent full text downloads, scraped patent pages, closed-access documents, or institutional authentication automation. Closed-access documents remain metadata-only.

## How to proceed

Open NotebookLM and import the generated Drive files manually.

**NotebookLM recommendation:**
Import downloaded PDFs from \`02_PAPERS_OA/\` plus \`paper_records.md\`, \`patent_records.md\`, \`corpus_summary.md\`, and \`manifest.csv\`.

${liveSearchNote}
${oaResolutionNote}

## Suggested NotebookLM questions

1. Which paper metadata records look most relevant to ${cleanInlineText(context.query)}?
2. Which records are open-access metadata versus closed or unknown-access metadata?
3. Which organisms, substrates, process conditions, and outcomes recur across the paper metadata?
4. Which claims need a primary paper review before supporting an R&D decision?
5. Which records should be prioritized for legal OA PDF resolution in the next milestone?
6. Which patent assignees, CPC codes, and invention titles appear most relevant to ${cleanInlineText(context.query)}?
${warnings}${sourceErrors}${patentWarnings}${patentErrors}
`;
}

export function createInitialCorpusFiles(
  context: CorpusRunContext,
  capabilities: KorpusCapabilities,
  paperRecords: NormalizedPaperRecord[] = [],
  paperSearchSummary?: PaperSearchSummary,
  patentRecords: NormalizedPatentRecord[] = [],
  patentSearchSummary?: PatentSearchSummary
): CorpusFilePlan[] {
  return [
    {
      key: "readme",
      fileName: "README_corpus.md",
      relativePath: "00_README/README_corpus.md",
      folderKey: "readme",
      mimeType: "text/markdown",
      content: createReadme(context, paperSearchSummary, patentSearchSummary),
      notebooklmReady: true
    },
    {
      key: "notebooklm_instructions",
      fileName: "notebooklm_import_instructions.md",
      relativePath: "00_README/notebooklm_import_instructions.md",
      folderKey: "readme",
      mimeType: "text/markdown",
      content: createNotebookLmInstructions(context),
      notebooklmReady: true
    },
    {
      key: "suggested_questions",
      fileName: "suggested_questions.md",
      relativePath: "00_README/suggested_questions.md",
      folderKey: "readme",
      mimeType: "text/markdown",
      content: createSuggestedQuestions(context),
      notebooklmReady: true
    },
    {
      key: "paper_records_md",
      fileName: "paper_records.md",
      relativePath: "03_PAPERS_METADATA_ONLY/paper_records.md",
      folderKey: "papersMetadataOnly",
      mimeType: "text/markdown",
      content: renderPaperRecordsMarkdown(paperRecords),
      notebooklmReady: true
    },
    {
      key: "paper_records_csv",
      fileName: "paper_records.csv",
      relativePath: "03_PAPERS_METADATA_ONLY/paper_records.csv",
      folderKey: "papersMetadataOnly",
      mimeType: "text/csv",
      content: renderPaperRecordsCsv(paperRecords),
      notebooklmReady: false
    },
    {
      key: "patent_records_md",
      fileName: "patent_records.md",
      relativePath: "04_PATENTS/patent_records.md",
      folderKey: "patents",
      mimeType: "text/markdown",
      content: renderPatentRecordsMarkdown(patentRecords),
      notebooklmReady: true
    },
    {
      key: "patent_records_csv",
      fileName: "patent_records.csv",
      relativePath: "04_PATENTS/patent_records.csv",
      folderKey: "patents",
      mimeType: "text/csv",
      content: renderPatentRecordsCsv(patentRecords),
      notebooklmReady: false
    },
    {
      key: "failed_downloads_csv",
      fileName: "failed_downloads.csv",
      relativePath: "01_MANIFEST/failed_downloads.csv",
      folderKey: "manifest",
      mimeType: "text/csv",
      content: renderFailedDownloadsCsv(paperSearchSummary?.failedDownloads),
      notebooklmReady: false
    },
    {
      key: "corpus_summary",
      fileName: "corpus_summary.md",
      relativePath: "05_BRIEFING/corpus_summary.md",
      folderKey: "briefing",
      mimeType: "text/markdown",
      content: createCorpusSummary(context, capabilities, paperSearchSummary, patentSearchSummary),
      notebooklmReady: true
    }
  ];
}

export function createManifestFilePlans(
  context: CorpusRunContext,
  uploadedFiles: UploadedCorpusFile[],
  records: ManifestRecord[],
  paperRecords: NormalizedPaperRecord[] = [],
  paperSearchSummary?: PaperSearchSummary,
  patentRecords: NormalizedPatentRecord[] = [],
  patentSearchSummary?: PatentSearchSummary
): CorpusFilePlan[] {
  const rightsReport = createRightsReport(records, paperSearchSummary, patentSearchSummary);
  const manifestCsv = buildManifestCsv(records);
  const manifestJson = buildManifestJson(
    context,
    uploadedFiles,
    records,
    rightsReport,
    paperRecords,
    paperSearchSummary ?? null,
    patentRecords,
    patentSearchSummary ?? null
  );

  return [
    {
      key: "manifest_csv",
      fileName: "manifest.csv",
      relativePath: "01_MANIFEST/manifest.csv",
      folderKey: "manifest",
      mimeType: "text/csv",
      content: manifestCsv,
      notebooklmReady: true
    },
    {
      key: "manifest_json",
      fileName: "manifest.json",
      relativePath: "01_MANIFEST/manifest.json",
      folderKey: "manifest",
      mimeType: "application/json",
      content: `${mdJson(manifestJson)}\n`,
      notebooklmReady: true
    },
    {
      key: "rights_report",
      fileName: "rights_report.json",
      relativePath: "01_MANIFEST/rights_report.json",
      folderKey: "manifest",
      mimeType: "application/json",
      content: `${mdJson(rightsReport)}\n`,
      notebooklmReady: true
    }
  ];
}
