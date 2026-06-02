import type { ManifestRecord } from "./manifest";

export const RIGHTS_POLICY =
  "Korpus milestone 1 creates generated corpus support files only. It does not download PDFs, bypass paywalls, or create source evidence records. Closed or unavailable external sources must be metadata-only in future milestones.";

export type RightsReport = {
  policy_used: string;
  downloaded_count: number;
  metadata_only_count: number;
  closed_access_count: number;
  requires_authentication_count: number;
  failed_count: number;
  generated_asset_count: number;
  notes: string[];
};

export function createRightsReport(records: ManifestRecord[]): RightsReport {
  return {
    policy_used: RIGHTS_POLICY,
    downloaded_count: records.filter((record) => record.download_status === "downloaded").length,
    metadata_only_count: records.filter((record) => record.download_status === "metadata_only").length,
    closed_access_count: records.filter((record) => record.rights_status === "closed_or_unknown").length,
    requires_authentication_count: records.filter((record) => record.requires_user_authentication).length,
    failed_count: records.filter((record) => record.download_status === "failed").length,
    generated_asset_count: records.filter((record) => record.source === "korpus_generated").length,
    notes: [
      "No closed-access PDFs were downloaded.",
      "No live literature or patent search was executed unless ENABLE_LIVE_SEARCH is explicitly enabled in a future milestone.",
      "Every generated asset is marked as simulated=false because no fake sources or fake evidence are created."
    ]
  };
}
