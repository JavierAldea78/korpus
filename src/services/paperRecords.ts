import { createHash } from "node:crypto";
import type { ManifestRecord } from "./manifest";
import type { NormalizedPaperRecord } from "./sources/types";

export function normalizeDoi(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "")
    .replace(/^doi:\s*/, "")
    .trim();

  return normalized || null;
}

function normalizeTitle(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleHash(title: string): string {
  return createHash("sha256").update(normalizeTitle(title)).digest("hex").slice(0, 20);
}

export function dedupePaperRecords(records: NormalizedPaperRecord[]): NormalizedPaperRecord[] {
  const seen = new Set<string>();
  const deduped: NormalizedPaperRecord[] = [];

  for (const record of records) {
    const doi = normalizeDoi(record.doi);
    const key = doi
      ? `doi:${doi}`
      : record.openalex_id
        ? `openalex:${record.openalex_id.trim().toLowerCase()}`
        : `title:${titleHash(record.title)}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push({
      ...record,
      doi,
      identifier: doi ?? record.openalex_id ?? titleHash(record.title)
    });
  }

  return deduped;
}

export function createPaperManifestRecord(
  runId: string,
  paper: NormalizedPaperRecord
): ManifestRecord {
  return {
    korpus_run_id: runId,
    document_type: paper.document_type,
    title: paper.title,
    identifier: paper.identifier ?? "",
    authors_or_inventors: paper.authors_or_inventors,
    assignee: paper.assignee ?? "",
    year: paper.year?.toString() ?? "",
    source: paper.source,
    source_url: paper.source_url,
    pdf_url: "",
    drive_file_id: "",
    drive_url: "",
    download_status: paper.download_status,
    rights_status: paper.rights_status,
    oa_status: paper.oa_status ?? "",
    notebooklm_ready: paper.notebooklm_ready,
    requires_user_authentication: paper.requires_user_authentication,
    simulated: paper.simulated,
    error: paper.error ?? "",
    unpaywall_is_oa: paper.unpaywall_is_oa,
    unpaywall_oa_status: paper.unpaywall_oa_status,
    unpaywall_best_pdf_url: paper.unpaywall_best_pdf_url,
    unpaywall_host_type: paper.unpaywall_host_type,
    unpaywall_license: paper.unpaywall_license,
    eligible_for_pdf_download: paper.eligible_for_pdf_download,
    pdf_downloaded_at: paper.pdf_downloaded_at,
    pdf_source_url: paper.pdf_source_url
  };
}

function yesNo(value: boolean): string {
  return value ? "yes" : "no";
}

function csvValue(value: unknown): string {
  const stringValue = String(value ?? "");
  if (/[",\r\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

export function renderPaperRecordsMarkdown(records: NormalizedPaperRecord[]): string {
  if (records.length === 0) {
    return `# Paper records

No live paper metadata records were added to this corpus.

PDFs were not downloaded by Korpus in this milestone.
`;
  }

  const sections = records.map((record, index) => {
    const identifiers = [
      record.doi ? `DOI: ${record.doi}` : null,
      record.openalex_id ? `OpenAlex ID: ${record.openalex_id}` : null
    ].filter(Boolean);

    return `## ${index + 1}. ${record.title}

- Year: ${record.year ?? "unknown"}
- Authors: ${record.authors_or_inventors || "unknown"}
- ${identifiers.join("\n- ") || "Identifier: unavailable"}
- Source URL: ${record.source_url}
- OpenAlex OA status: ${record.oa_status ?? "unknown"}
- Unpaywall OA status: ${record.unpaywall_oa_status ?? "not resolved"}
- Legal PDF candidate: ${yesNo(!!record.unpaywall_best_pdf_url)}
- Eligible for future PDF download: ${yesNo(!!record.eligible_for_pdf_download)}
- PDF downloaded: ${record.download_status === "downloaded" ? `yes (${record.pdf_downloaded_at})` : record.download_status === "failed" ? `failed: ${record.error}` : "no"}
${record.drive_url ? `- Drive PDF link: ${record.drive_url}\n` : ""}
- Requires user authentication: ${yesNo(record.requires_user_authentication)}
${record.unpaywall_best_pdf_url ? `- Legal PDF URL (source): ${record.unpaywall_best_pdf_url}\n` : ""}
- Note: ${record.download_status === "downloaded" ? "PDF downloaded and uploaded to Drive." : "PDF was not downloaded or download failed."}

${record.abstract ? `### Abstract\n\n${record.abstract}\n` : "Abstract: unavailable\n"}`;
  });

  return `# Paper records

These records include live paper metadata and legally downloaded OA PDFs when available.

${sections.join("\n")}
`;
}

export function renderPaperRecordsCsv(records: NormalizedPaperRecord[]): string {
  const columns: Array<keyof NormalizedPaperRecord> = [
    "document_type",
    "title",
    "identifier",
    "doi",
    "openalex_id",
    "authors_or_inventors",
    "year",
    "source",
    "source_url",
    "doi_url",
    "oa_status",
    "is_oa",
    "download_status",
    "rights_status",
    "requires_user_authentication",
    "notebooklm_ready",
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
    "drive_file_id",
    "drive_url"
  ];

  const header = columns.join(",");
  const rows = records.map((record) => columns.map((column) => csvValue(record[column])).join(","));

  return `${[header, ...rows].join("\n")}\n`;
}

export function renderFailedDownloadsCsv(
  failedDownloads: Array<{
    title: string;
    identifier: string;
    source_url: string;
    attempted_pdf_url: string;
    reason: string;
    timestamp: string;
  }> = []
): string {
  const header = "title,identifier,source_url,attempted_pdf_url,reason,timestamp";
  
  if (failedDownloads.length === 0) {
    return `${header}\n`;
  }

  const rows = failedDownloads.map((f) => 
    [f.title, f.identifier, f.source_url, f.attempted_pdf_url, f.reason, f.timestamp]
      .map(csvValue)
      .join(",")
  );

  return `${[header, ...rows].join("\n")}\n`;
}
