import type { CorpusRunContext, UploadedCorpusFile } from "./types";
import type { RightsReport } from "./rights";
import type { PaperSearchSummary, PatentSearchSummary } from "./sourceSummary";
import type { NormalizedPaperRecord, NormalizedPatentRecord } from "./sources/types";

export type ManifestRecord = {
  korpus_run_id: string;
  document_type: string;
  title: string;
  identifier: string;
  authors_or_inventors: string;
  assignee: string;
  year: string;
  source: string;
  source_url: string;
  pdf_url: string;
  drive_file_id: string;
  drive_url: string;
  download_status: string;
  rights_status: string;
  oa_status: string;
  notebooklm_ready: boolean;
  requires_user_authentication: boolean;
  simulated: boolean;
  error: string;
  unpaywall_is_oa?: boolean;
  unpaywall_oa_status?: string;
  unpaywall_best_pdf_url?: string;
  unpaywall_host_type?: string;
  unpaywall_license?: string;
  eligible_for_pdf_download?: boolean;
  pdf_downloaded_at?: string;
  pdf_source_url?: string;
  semantic_scholar_id?: string | null;
  semantic_scholar_url?: string | null;
  citation_count?: number | null;
  influential_citation_count?: number | null;
  venue?: string | null;
  fields_of_study?: string | null;
};

export const manifestColumns: Array<keyof ManifestRecord> = [
  "korpus_run_id",
  "document_type",
  "title",
  "identifier",
  "authors_or_inventors",
  "assignee",
  "year",
  "source",
  "source_url",
  "pdf_url",
  "drive_file_id",
  "drive_url",
  "download_status",
  "rights_status",
  "oa_status",
  "notebooklm_ready",
  "requires_user_authentication",
  "simulated",
  "error",
  "unpaywall_is_oa",
  "unpaywall_oa_status",
  "unpaywall_best_pdf_url",
  "unpaywall_host_type",
  "unpaywall_license",
  "eligible_for_pdf_download",
  "pdf_downloaded_at",
  "pdf_source_url",
  "semantic_scholar_id",
  "semantic_scholar_url",
  "citation_count",
  "influential_citation_count",
  "venue",
  "fields_of_study"
];

function escapeCsvValue(value: unknown): string {
  const stringValue = String(value ?? "");
  if (/[",\r\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

export function createGeneratedAssetRecord(
  context: CorpusRunContext,
  file: UploadedCorpusFile
): ManifestRecord {
  return {
    korpus_run_id: context.runId,
    document_type: file.mimeType.includes("json")
      ? "generated_json"
      : file.mimeType.includes("csv")
        ? "generated_csv"
        : "generated_markdown",
    title: file.fileName,
    identifier: `${context.runId}:${file.relativePath}`,
    authors_or_inventors: "",
    assignee: "",
    year: new Date(context.timestamp).getUTCFullYear().toString(),
    source: "korpus_generated",
    source_url: "",
    pdf_url: "",
    drive_file_id: file.driveFileId,
    drive_url: file.driveUrl,
    download_status: "generated",
    rights_status: "generated_by_user_request",
    oa_status: "not_applicable",
    notebooklm_ready: file.notebooklmReady,
    requires_user_authentication: false,
    simulated: false,
    error: ""
  };
}

export function buildManifestCsv(records: ManifestRecord[]): string {
  const header = manifestColumns.join(",");
  const rows = records.map((record) =>
    manifestColumns.map((column) => escapeCsvValue(record[column])).join(",")
  );

  return `${[header, ...rows].join("\n")}\n`;
}

export type ManifestJson = {
  run: {
    korpus_run_id: string;
    generated_at: string;
    app: string;
  };
  original_query: string;
  expanded_queries: string[];
  generated_files: Array<{
    file_name: string;
    relative_path: string;
    mime_type: string;
    drive_file_id: string;
    drive_url: string;
    notebooklm_ready: boolean;
  }>;
  source_counts: {
    generated_files: number;
    live_literature_results: number;
    open_access_pdfs: number;
    metadata_only_records: number;
    patents: number;
  };
  rights_summary: RightsReport;
  paper_search: PaperSearchSummary | null;
  patent_search: PatentSearchSummary | null;
  errors: string[];
  drive: {
    root_folder_id: string;
    root_folder_url: string;
    query_folder_id: string;
    query_folder_url: string;
    run_folder_id: string;
    run_folder_url: string;
    folders: Record<string, { id: string; url: string }>;
  };
  records: ManifestRecord[];
  paper_records: NormalizedPaperRecord[];
  patent_records: NormalizedPatentRecord[];
};

export function buildManifestJson(
  context: CorpusRunContext,
  files: UploadedCorpusFile[],
  records: ManifestRecord[],
  rightsReport: RightsReport,
  paperRecords: NormalizedPaperRecord[] = [],
  paperSearchSummary: PaperSearchSummary | null = null,
  patentRecords: NormalizedPatentRecord[] = [],
  patentSearchSummary: PatentSearchSummary | null = null
): ManifestJson {
  const metadataOnlyRecords = records.filter((record) => record.download_status === "metadata_only");

  return {
    run: {
      korpus_run_id: context.runId,
      generated_at: context.timestamp,
      app: "Korpus"
    },
    original_query: context.query,
    expanded_queries: context.expandedQueries,
    generated_files: files.map((file) => ({
      file_name: file.fileName,
      relative_path: file.relativePath,
      mime_type: file.mimeType,
      drive_file_id: file.driveFileId,
      drive_url: file.driveUrl,
      notebooklm_ready: file.notebooklmReady
    })),
    source_counts: {
      generated_files: files.length,
      live_literature_results: paperRecords.length,
      open_access_pdfs: 0,
      metadata_only_records: metadataOnlyRecords.length,
      patents: patentRecords.length
    },
    rights_summary: rightsReport,
    paper_search: paperSearchSummary,
    patent_search: patentSearchSummary,
    errors: [
      ...(paperSearchSummary?.sourceErrors ?? []),
      ...(patentSearchSummary?.patentSourceErrors ?? [])
    ],
    drive: {
      root_folder_id: context.folderStructure.root.id,
      root_folder_url: context.folderStructure.root.url,
      query_folder_id: context.folderStructure.query.id,
      query_folder_url: context.folderStructure.query.url,
      run_folder_id: context.folderStructure.run.id,
      run_folder_url: context.folderStructure.run.url,
      folders: Object.fromEntries(
        Object.entries(context.folderStructure.folders).map(([key, folder]) => [
          key,
          {
            id: folder.id,
            url: folder.url
          }
        ])
      )
    },
    records,
    paper_records: paperRecords,
    patent_records: patentRecords
  };
}
