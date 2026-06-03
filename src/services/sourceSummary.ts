import type { NormalizedPaperRecord, NormalizedPatentRecord, PatentSourceResult, SourceSearchResult } from "./sources/types";
import type { UnpaywallBatchResult } from "./sources/unpaywall";
import type { PdfBatchDownloadResult } from "./pdfDownloader";
import type { SemanticScholarSourceResult } from "./sources/semanticScholar";
import { SEMANTIC_SCHOLAR_RATE_LIMIT_POLICY } from "./sources/semanticScholar";

export type PaperSearchSummary = {
  liveSearchEnabled: boolean;
  oaResolutionEnabled: boolean;
  pdfDownloadEnabled: boolean;
  openalexStatus: SourceSearchResult["status"];
  crossrefStatus?: SourceSearchResult["status"];
  semanticScholarEnabled: boolean;
  semanticScholarStatus: SourceSearchResult["status"];
  semanticScholarRecordsFound: number;
  semanticScholarRecordsMerged: number;
  semanticScholarErrorsCount: number;
  semanticScholarRateLimitPolicy: string;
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

export type PatentSearchSummary = {
  patentSearchEnabled: boolean;
  patentSourceStatus: PatentSourceResult["status"];
  patentRecordsFoundCount: number;
  patentMetadataOnlyCount: number;
  patentErrorsCount: number;
  patentSourceWarnings: string[];
  patentSourceErrors: string[];
  patentRawCount: number;
  topAssignees: string[];
};

export function createPaperSearchSummary(input: {
  liveSearchEnabled: boolean;
  oaResolutionEnabled: boolean;
  pdfDownloadEnabled: boolean;
  openalexResult: SourceSearchResult;
  crossrefResult?: SourceSearchResult;
  semanticScholarResult?: SemanticScholarSourceResult;
  semanticScholarEnrichment?: {
    recordsMerged: number;
    errors: string[];
    warnings: string[];
  };
  semanticScholarEnabled?: boolean;
  semanticScholarRecordsMerged?: number;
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
    semanticScholarEnabled: input.semanticScholarEnabled ?? false,
    semanticScholarStatus: input.semanticScholarResult?.status ?? "DISABLED",
    semanticScholarRecordsFound: input.semanticScholarResult?.records.length ?? 0,
    semanticScholarRecordsMerged: input.semanticScholarRecordsMerged ?? 0,
    semanticScholarErrorsCount:
      (input.semanticScholarResult?.errors.length ?? 0) +
      (input.semanticScholarEnrichment?.errors.length ?? 0),
    semanticScholarRateLimitPolicy: SEMANTIC_SCHOLAR_RATE_LIMIT_POLICY,
    unpaywallStatus: input.unpaywallResult?.status,
    openalexRawCount: input.openalexResult.rawCount ?? input.openalexResult.records.length,
    crossrefRawCount: input.crossrefResult?.rawCount ?? input.crossrefResult?.records.length ?? 0,
    unpaywallRecordsChecked: input.unpaywallResult?.recordsChecked ?? 0,
    unpaywallOaConfirmedCount: input.unpaywallResult?.oaConfirmedCount ?? 0,
    unpaywallEligibleForDownloadCount: input.unpaywallResult?.eligibleForDownloadCount ?? 0,
    pdfDownloadedCount: input.pdfResult?.downloadedCount ?? 0,
    pdfFailedCount: input.pdfResult?.failedCount ?? 0,
    papersFound:
      input.openalexResult.records.length +
      (input.crossrefResult?.records.length ?? 0) +
      (input.semanticScholarResult?.records.length ?? 0),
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
      ...(input.semanticScholarResult?.errors ?? []),
      ...(input.semanticScholarEnrichment?.errors ?? []),
      ...(input.unpaywallResult?.errors ?? [])
    ],
    sourceWarnings: [
      ...input.openalexResult.warnings,
      ...(input.crossrefResult?.warnings ?? []),
      ...(input.semanticScholarResult?.warnings ?? []),
      ...(input.semanticScholarEnrichment?.warnings ?? []),
      ...(input.unpaywallResult?.warnings ?? [])
    ],
    failedDownloads: input.pdfResult?.failedRecords ?? []
  };
}

export function createPatentSearchSummary(input: {
  patentSearchEnabled: boolean;
  patentResult: PatentSourceResult;
  dedupedRecords: NormalizedPatentRecord[];
  topAssignees: string[];
}): PatentSearchSummary {
  return {
    patentSearchEnabled: input.patentSearchEnabled,
    patentSourceStatus: input.patentResult.status,
    patentRecordsFoundCount: input.patentResult.records.length,
    patentMetadataOnlyCount: input.dedupedRecords.filter(
      (record) => record.download_status === "metadata_only"
    ).length,
    patentErrorsCount: input.patentResult.errors.length,
    patentSourceWarnings: input.patentResult.warnings,
    patentSourceErrors: input.patentResult.errors,
    patentRawCount: input.patentResult.rawCount ?? input.patentResult.records.length,
    topAssignees: input.topAssignees
  };
}
