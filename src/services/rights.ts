import type { ManifestRecord } from "./manifest";
import type { PaperSearchSummary } from "./sourceSummary";

export const RIGHTS_POLICY =
  "KORPUS-002 creates generated corpus support files and live paper metadata records only. It does not download PDFs, full text, closed-access files, or bypass paywalls. Closed or unavailable external sources remain metadata-only.";

export type RightsReport = {
  policy_used: string;
  live_search_enabled: boolean;
  pdf_download_enabled: boolean;
  openalex_status: string;
  crossref_status?: string;
  downloaded_count: number;
  metadata_only_count: number;
  oa_metadata_count: number;
  closed_or_unknown_metadata_count: number;
  closed_access_count: number;
  requires_authentication_count: number;
  failed_count: number;
  failed_source_count: number;
  generated_asset_count: number;
  notes: string[];
  policy_notes: string[];
  source_errors: string[];
};

export function createRightsReport(
  records: ManifestRecord[],
  paperSearchSummary?: PaperSearchSummary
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
    pdf_download_enabled: paperSearchSummary?.pdfDownloadEnabled ?? false,
    openalex_status: paperSearchSummary?.openalexStatus ?? "DISABLED",
    crossref_status: paperSearchSummary?.crossrefStatus,
    downloaded_count: records.filter((record) => record.download_status === "downloaded").length,
    metadata_only_count: metadataOnlyCount,
    oa_metadata_count: oaMetadataCount,
    closed_or_unknown_metadata_count: closedOrUnknownCount,
    closed_access_count: closedOrUnknownCount,
    requires_authentication_count: records.filter((record) => record.requires_user_authentication).length,
    failed_count: records.filter((record) => record.download_status === "failed").length,
    failed_source_count: sourceErrors.length,
    generated_asset_count: records.filter((record) => record.source === "korpus_generated").length,
    notes: [
      "No closed-access PDFs were downloaded.",
      "PDF download is not enabled in this milestone.",
      "Every generated asset and metadata record is marked as simulated=false because no fake sources or fake evidence are created."
    ],
    policy_notes: [
      "KORPUS-002 performs paper metadata search only.",
      "Open-access metadata does not imply a PDF was downloaded.",
      "Closed or unknown-access records remain metadata-only and may require user authentication outside Korpus."
    ],
    source_errors: sourceErrors
  };
}
