import { createHash } from "node:crypto";
import type { ManifestRecord } from "./manifest";
import type { NormalizedPatentRecord } from "./sources/types";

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

function normalizeIdentifier(value: string | null | undefined): string | null {
  const normalized = value?.trim().toUpperCase().replace(/\s+/g, "") ?? "";
  return normalized || null;
}

export function dedupePatentRecords(records: NormalizedPatentRecord[]): NormalizedPatentRecord[] {
  const seen = new Set<string>();
  const deduped: NormalizedPatentRecord[] = [];

  for (const record of records) {
    const identifier = normalizeIdentifier(record.patent_number ?? record.identifier);
    const key = identifier ? `patent:${identifier}` : `title:${titleHash(record.title)}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push({
      ...record,
      identifier: identifier ?? record.identifier,
      patent_number: identifier ?? record.patent_number
    });
  }

  return deduped;
}

export function createPatentManifestRecord(
  runId: string,
  patent: NormalizedPatentRecord
): ManifestRecord {
  return {
    korpus_run_id: runId,
    document_type: patent.document_type,
    title: patent.title,
    identifier: patent.identifier,
    authors_or_inventors: patent.authors_or_inventors,
    assignee: patent.assignee ?? "",
    year: patent.year?.toString() ?? "",
    source: patent.source,
    source_url: patent.source_url,
    pdf_url: "",
    drive_file_id: "",
    drive_url: "",
    download_status: patent.download_status,
    rights_status: patent.rights_status,
    oa_status: "",
    notebooklm_ready: patent.notebooklm_ready,
    requires_user_authentication: false,
    simulated: patent.simulated,
    error: patent.error ?? ""
  };
}

function csvValue(value: unknown): string {
  const stringValue = String(value ?? "");
  if (/[",\r\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

export function renderPatentRecordsMarkdown(records: NormalizedPatentRecord[]): string {
  if (records.length === 0) {
    return `# Patent records

No patent metadata records were added to this corpus.

Patent search may be disabled or unavailable. Patent PDFs were not downloaded by Korpus in this milestone.
`;
  }

  const sections = records.map((record, index) => `## ${index + 1}. ${record.title}

- Patent number / identifier: ${record.patent_number ?? record.identifier}
- Assignee: ${record.assignee ?? "unavailable"}
- Inventors: ${record.inventors || "unavailable"}
- Year: ${record.year ?? "unknown"}
- Publication date: ${record.publication_date ?? "unknown"}
- Jurisdictions: ${record.jurisdictions ?? "unknown"}
- CPC codes: ${record.cpc_codes ?? "unavailable"}
- Source URL: ${record.source_url}
- Rights status: ${record.rights_status}
- Note: metadata-only patent record; patent PDF not downloaded in this milestone

${record.abstract ? `### Abstract\n\n${record.abstract}\n` : "Abstract: unavailable\n"}
${record.claims_excerpt ? `### Claims excerpt\n\n${record.claims_excerpt}\n` : "Claims excerpt: unavailable\n"}`);

  return `# Patent records

These records are public patent metadata only. Korpus did not download patent PDFs in this milestone.

${sections.join("\n")}
`;
}

export function renderPatentRecordsCsv(records: NormalizedPatentRecord[]): string {
  const columns: Array<keyof NormalizedPatentRecord> = [
    "document_type",
    "title",
    "identifier",
    "patent_number",
    "inventors",
    "authors_or_inventors",
    "assignee",
    "year",
    "publication_date",
    "source",
    "source_url",
    "abstract",
    "claims_excerpt",
    "jurisdictions",
    "cpc_codes",
    "download_status",
    "rights_status",
    "notebooklm_ready",
    "simulated",
    "error"
  ];

  const header = columns.join(",");
  const rows = records.map((record) => columns.map((column) => csvValue(record[column])).join(","));

  return `${[header, ...rows].join("\n")}\n`;
}

export function summarizeTopPatentAssignees(records: NormalizedPatentRecord[]): string[] {
  const counts = new Map<string, number>();

  for (const record of records) {
    if (!record.assignee) {
      continue;
    }

    for (const assignee of record.assignee.split(";").map((value) => value.trim()).filter(Boolean)) {
      counts.set(assignee, (counts.get(assignee) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 5)
    .map(([assignee, count]) => `${assignee} (${count})`);
}
