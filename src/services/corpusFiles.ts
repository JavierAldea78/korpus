import type { KorpusCapabilities } from "../lib/env";
import type { CorpusFilePlan, CorpusRunContext, UploadedCorpusFile } from "./types";
import type { ManifestRecord } from "./manifest";
import { buildManifestCsv, buildManifestJson } from "./manifest";
import { createRightsReport } from "./rights";

function cleanInlineText(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

function mdJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function createReadme(context: CorpusRunContext): string {
  const query = cleanInlineText(context.query);

  return `# Korpus corpus: ${query}

Original query: ${query}

Generated timestamp: ${context.timestamp}

Korpus run ID: ${context.runId}

## Purpose

This folder contains a NotebookLM-ready corpus scaffold for the R&D question above. It is designed to help you start a traceable research notebook in Google Drive without inventing sources or mixing rights statuses.

## Rights warning

Milestone 1 generated support files only. No live literature search, patent search, closed-access PDF download, or paywall bypass was executed. Future source records must keep rights metadata in the manifest. Closed-access documents should remain metadata-only unless you have explicit rights to upload them.

## Use in NotebookLM

Open NotebookLM, create a new notebook, add sources from Google Drive, and select the generated Markdown, CSV, and JSON files in this Drive folder. Start with README_corpus.md, corpus_summary.md, manifest.csv, rights_report.json, and suggested_questions.md.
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
   - Traceability: manifest.csv, manifest.json, and rights_report.json
   - Research planning: suggested_questions.md
7. Review NotebookLM source limits before adding future PDFs or large source sets.
8. Do not upload closed-access documents unless you have rights to use them in NotebookLM.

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
  capabilities: KorpusCapabilities
): string {
  const liveSearchNote = capabilities.liveSearchEnabled
    ? "Live literature search is enabled in configuration, but this milestone build path only uploaded generated corpus support files."
    : "No live literature/patent search was executed.";

  return `# Corpus summary

## What was generated

Korpus created a Google Drive corpus folder for:

${cleanInlineText(context.query)}

Generated support files include a README, NotebookLM import instructions, suggested questions, manifest files, a rights report, and this summary.

## What is missing

This milestone does not include external papers, patents, OA PDFs, closed-access documents, or source evidence records. OpenAlex, Crossref, Unpaywall, and patent connectors are present as disabled stubs and must not be treated as source data.

## How to proceed

Open NotebookLM and import the generated Drive files manually. When future source search is enabled, review the manifest and rights report before importing any new documents.

${liveSearchNote}
`;
}

export function createInitialCorpusFiles(
  context: CorpusRunContext,
  capabilities: KorpusCapabilities
): CorpusFilePlan[] {
  return [
    {
      key: "readme",
      fileName: "README_corpus.md",
      relativePath: "00_README/README_corpus.md",
      folderKey: "readme",
      mimeType: "text/markdown",
      content: createReadme(context),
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
      key: "corpus_summary",
      fileName: "corpus_summary.md",
      relativePath: "05_BRIEFING/corpus_summary.md",
      folderKey: "briefing",
      mimeType: "text/markdown",
      content: createCorpusSummary(context, capabilities),
      notebooklmReady: true
    }
  ];
}

export function createManifestFilePlans(
  context: CorpusRunContext,
  uploadedFiles: UploadedCorpusFile[],
  records: ManifestRecord[]
): CorpusFilePlan[] {
  const rightsReport = createRightsReport(records);
  const manifestCsv = buildManifestCsv(records);
  const manifestJson = buildManifestJson(context, uploadedFiles, records, rightsReport);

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
