import type { NormalizedPaperRecord, SourceSearchResult } from "./sources/types";

export type PaperSearchSummary = {
  liveSearchEnabled: boolean;
  pdfDownloadEnabled: boolean;
  openalexStatus: SourceSearchResult["status"];
  crossrefStatus?: SourceSearchResult["status"];
  openalexRawCount: number;
  crossrefRawCount: number;
  papersFound: number;
  papersDeduplicated: number;
  metadataOnlyCount: number;
  oaMetadataCount: number;
  closedOrUnknownMetadataCount: number;
  requiresAuthenticationCount: number;
  sourceErrors: string[];
  sourceWarnings: string[];
};

export function createPaperSearchSummary(input: {
  liveSearchEnabled: boolean;
  pdfDownloadEnabled: boolean;
  openalexResult: SourceSearchResult;
  crossrefResult?: SourceSearchResult;
  dedupedRecords: NormalizedPaperRecord[];
}): PaperSearchSummary {
  const records = input.dedupedRecords;

  return {
    liveSearchEnabled: input.liveSearchEnabled,
    pdfDownloadEnabled: input.pdfDownloadEnabled,
    openalexStatus: input.openalexResult.status,
    crossrefStatus: input.crossrefResult?.status,
    openalexRawCount: input.openalexResult.rawCount ?? input.openalexResult.records.length,
    crossrefRawCount: input.crossrefResult?.rawCount ?? input.crossrefResult?.records.length ?? 0,
    papersFound: input.openalexResult.records.length + (input.crossrefResult?.records.length ?? 0),
    papersDeduplicated: records.length,
    metadataOnlyCount: records.filter((record) => record.download_status === "metadata_only").length,
    oaMetadataCount: records.filter((record) => record.rights_status === "open_access_metadata").length,
    closedOrUnknownMetadataCount: records.filter(
      (record) => record.rights_status === "closed_or_unknown_metadata"
    ).length,
    requiresAuthenticationCount: records.filter((record) => record.requires_user_authentication).length,
    sourceErrors: [...input.openalexResult.errors, ...(input.crossrefResult?.errors ?? [])],
    sourceWarnings: [...input.openalexResult.warnings, ...(input.crossrefResult?.warnings ?? [])]
  };
}
