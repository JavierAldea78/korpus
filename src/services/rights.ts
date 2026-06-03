import type { ManifestRecord } from "./manifest";
import type { PaperSearchSummary, PatentSearchSummary } from "./sourceSummary";

export const RIGHTS_POLICY =
  "KORPUS-002 creates generated corpus support files and live paper metadata records only. It does not download PDFs, full text, closed-access files, or bypass paywalls. Closed or unavailable external sources remain metadata-only.";

export type RightsReport = {
  policy_used: string;
  live_search_enabled: boolean;
  oa_resolution_enabled: boolean;
  pdf_download_enabled: boolean;
  openalex_status: string;
  crossref_status?: string;
  semantic_scholar_enabled: boolean;
  semantic_scholar_status: string;
  semantic_scholar_records_found: number;
  semantic_scholar_records_merged: number;
  semantic_scholar_errors_count: number;
  semantic_scholar_rate_limit_policy: string;
  unpaywall_status?: string;
  patent_search_enabled: boolean;
  patent_source_status: string;
  patent_records_found_count: number;
  patent_metadata_only_count: number;
  patent_errors_count: number;
  patent_source_warnings: string[];
  downloaded_count: number;
  metadata_only_count: number;
  oa_metadata_count: number;
  closed_or_unknown_metadata_count: number;
  closed_access_count: number;
  requires_authentication_count: number;
  unpaywall_records_checked: number;
  unpaywall_oa_confirmed_count: number;
  eligible_for_pdf_download_count: number;
  pdf_download_attempted_count: number;
  pdf_downloaded_count: number;
  pdf_download_failed_count: number;
  skipped_not_eligible_count: number;
  skipped_no_doi_count: number;
  unpaywall_errors_count: number;
  failed_count: number;
  failed_source_count: number;
  generated_asset_count: number;
  notes: string[];
  policy_notes: string[];
  source_errors: string[];
};

export function createRightsReport(
  records: ManifestRecord[],
  paperSearchSummary?: PaperSearchSummary,
  patentSearchSummary?: PatentSearchSummary
): RightsReport {
  const metadataOnlyCount = records.filter((record) => record.download_status === "metadata_only").length;
  const oaMetadataCount = records.filter(
    (record) => record.rights_status === "open_access_metadata"
  ).length;
  const closedOrUnknownCount = records.filter(
    (record) =>
      record.rights_status === "closed_or_unknown_metadata" ||
      record.rights_status === "closed_or_unknown"
  ).length;
  const sourceErrors = paperSearchSummary?.sourceErrors ?? [];

  return {
    policy_used: RIGHTS_POLICY,
    live_search_enabled: paperSearchSummary?.liveSearchEnabled ?? false,
    oa_resolution_enabled: paperSearchSummary?.oaResolutionEnabled ?? false,
    pdf_download_enabled: paperSearchSummary?.pdfDownloadEnabled ?? false,
    openalex_status: paperSearchSummary?.openalexStatus ?? "DISABLED",
    crossref_status: paperSearchSummary?.crossrefStatus,
    semantic_scholar_enabled: paperSearchSummary?.semanticScholarEnabled ?? false,
    semantic_scholar_status: paperSearchSummary?.semanticScholarStatus ?? "DISABLED",
    semantic_scholar_records_found: paperSearchSummary?.semanticScholarRecordsFound ?? 0,
    semantic_scholar_records_merged: paperSearchSummary?.semanticScholarRecordsMerged ?? 0,
    semantic_scholar_errors_count: paperSearchSummary?.semanticScholarErrorsCount ?? 0,
    semantic_scholar_rate_limit_policy:
      paperSearchSummary?.semanticScholarRateLimitPolicy ?? "1 request every 1200ms, no parallel requests",
    unpaywall_status: paperSearchSummary?.unpaywallStatus,
    patent_search_enabled: patentSearchSummary?.patentSearchEnabled ?? false,
    patent_source_status: patentSearchSummary?.patentSourceStatus ?? "DISABLED",
    patent_records_found_count: patentSearchSummary?.patentRecordsFoundCount ?? 0,
    patent_metadata_only_count: patentSearchSummary?.patentMetadataOnlyCount ?? 0,
    patent_errors_count: patentSearchSummary?.patentErrorsCount ?? 0,
    patent_source_warnings: patentSearchSummary?.patentSourceWarnings ?? [],
    downloaded_count: records.filter((record) => record.download_status === "downloaded").length,
    metadata_only_count: metadataOnlyCount,
    oa_metadata_count: oaMetadataCount,
    closed_or_unknown_metadata_count: closedOrUnknownCount,
    closed_access_count: closedOrUnknownCount,
    requires_authentication_count: records.filter((record) => record.requires_user_authentication).length,
    unpaywall_records_checked: paperSearchSummary?.unpaywallRecordsChecked ?? 0,
    unpaywall_oa_confirmed_count: paperSearchSummary?.unpaywallOaConfirmedCount ?? 0,
    eligible_for_pdf_download_count: paperSearchSummary?.unpaywallEligibleForDownloadCount ?? 0,
    pdf_download_attempted_count: (paperSearchSummary?.pdfDownloadedCount ?? 0) + (paperSearchSummary?.pdfFailedCount ?? 0),
    pdf_downloaded_count: paperSearchSummary?.pdfDownloadedCount ?? 0,
    pdf_download_failed_count: paperSearchSummary?.pdfFailedCount ?? 0,
    skipped_not_eligible_count: (paperSearchSummary?.papersDeduplicated ?? 0) - (paperSearchSummary?.unpaywallEligibleForDownloadCount ?? 0),
    skipped_no_doi_count: paperSearchSummary?.skippedNoDoiCount ?? 0,
    unpaywall_errors_count: paperSearchSummary?.unpaywallErrorsCount ?? 0,
    failed_count: records.filter((record) => record.download_status === "failed").length,
    failed_source_count: sourceErrors.length + (patentSearchSummary?.patentSourceErrors.length ?? 0),
    generated_asset_count: records.filter((record) => record.source === "korpus_generated").length,
    notes: [
      "No closed-access PDFs were downloaded.",
      "Semantic Scholar is used as metadata-only enrichment and does not trigger PDF downloads.",
      "Patent metadata records are metadata-only. Patent PDFs are not downloaded in this milestone.",
      "PDFs were downloaded only when Unpaywall metadata indicated an OA PDF candidate. Closed/unknown records remained metadata-only.",
      "Every generated asset and metadata record is marked as simulated=false because no fake sources or fake evidence are created."
    ],
    policy_notes: [
      "KORPUS-004 performs legal OA PDF download for eligible records.",
      "KORPUS-006 adds Semantic Scholar metadata enrichment only and enforces a 1 request every 1200ms sequential policy.",
      "KORPUS-005 adds patent metadata records only and does not download patent PDFs.",
      "Open-access metadata does not imply a PDF was downloaded.",
      "Closed or unknown-access records remain metadata-only and may require user authentication outside Korpus."
    ],
    source_errors: [...sourceErrors, ...(patentSearchSummary?.patentSourceErrors ?? [])]
  };
}
