import type { NormalizedPaperRecord, SourceSearchResult } from "./sources/types";
import type { UnpaywallBatchResult } from "./sources/unpaywall";
import type { PdfBatchDownloadResult } from "./pdfDownloader";

export type PaperSearchSummary = {
  liveSearchEnabled: boolean;
  oaResolutionEnabled: boolean;
  pdfDownloadEnabled: boolean;
  openalexStatus: SourceSearchResult["status"];
  crossrefStatus?: SourceSearchResult["status"];
  unpaywallStatus?: UnpaywallBatchResult["status"];
  openalexRawCount: number;
  crossrefRawCount: number;
  unpaywallRecordsChecked: number;
  unpaywallOaConfirmedCount: number;
  unpaywallEligibleForDownloadCount: number;
  pdfDownloadedCount: number;
  pdfFailedCount: number;
  papersFound: number;
  papersDeduplicated: number;
  metadataOnlyCount: number;
  oaMetadataCount: number;
  closedOrUnknownMetadataCount: number;
  requiresAuthenticationCount: number;
  skippedNoDoiCount: number;
  unpaywallErrorsCount: number;
  sourceErrors: string[];
  sourceWarnings: string[];
  failedDownloads: PdfBatchDownloadResult["failedRecords"];
};

export function createPaperSearchSummary(input: {
  liveSearchEnabled: boolean;
  oaResolutionEnabled: boolean;
  pdfDownloadEnabled: boolean;
  openalexResult: SourceSearchResult;
  crossrefResult?: SourceSearchResult;
  unpaywallResult?: UnpaywallBatchResult;
  pdfResult?: PdfBatchDownloadResult;
  dedupedRecords: NormalizedPaperRecord[];
}): PaperSearchSummary {
  const records = input.dedupedRecords;

  return {
    liveSearchEnabled: input.liveSearchEnabled,
    oaResolutionEnabled: input.oaResolutionEnabled,
    pdfDownloadEnabled: input.pdfDownloadEnabled,
    openalexStatus: input.openalexResult.status,
    crossrefStatus: input.crossrefResult?.status,
    unpaywallStatus: input.unpaywallResult?.status,
    openalexRawCount: input.openalexResult.rawCount ?? input.openalexResult.records.length,
    crossrefRawCount: input.crossrefResult?.rawCount ?? input.crossrefResult?.records.length ?? 0,
    unpaywallRecordsChecked: input.unpaywallResult?.recordsChecked ?? 0,
    unpaywallOaConfirmedCount: input.unpaywallResult?.oaConfirmedCount ?? 0,
    unpaywallEligibleForDownloadCount: input.unpaywallResult?.eligibleForDownloadCount ?? 0,
    pdfDownloadedCount: input.pdfResult?.downloadedCount ?? 0,
    pdfFailedCount: input.pdfResult?.failedCount ?? 0,
    papersFound: input.openalexResult.records.length + (input.crossrefResult?.records.length ?? 0),
    papersDeduplicated: records.length,
    metadataOnlyCount: records.filter((record) => record.download_status === "metadata_only").length,
    oaMetadataCount: records.filter((record) => record.rights_status === "open_access_metadata").length,
    closedOrUnknownMetadataCount: records.filter(
      (record) => record.rights_status === "closed_or_unknown_metadata"
    ).length,
    requiresAuthenticationCount: records.filter((record) => record.requires_user_authentication).length,
    skippedNoDoiCount: input.unpaywallResult?.skippedNoDoiCount ?? 0,
    unpaywallErrorsCount: input.unpaywallResult?.errorsCount ?? 0,
    sourceErrors: [
      ...input.openalexResult.errors,
      ...(input.crossrefResult?.errors ?? []),
      ...(input.unpaywallResult?.errors ?? [])
    ],
    sourceWarnings: [
      ...input.openalexResult.warnings,
      ...(input.crossrefResult?.warnings ?? []),
      ...(input.unpaywallResult?.warnings ?? [])
    ],
    failedDownloads: input.pdfResult?.failedRecords ?? []
  };
}
