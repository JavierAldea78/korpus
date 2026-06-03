import { randomUUID } from "node:crypto";
import { createIdempotencyKey, normalizeQueryForIdempotency } from "./idempotency";
import { createQuerySlug } from "./queryExpansion";
import type { KorpusRun, KorpusRunStatus, GeneratedFileRecord, RunStore } from "./runTypes";
import type { UploadedCorpusFile } from "./types";

const reusableStatuses: KorpusRunStatus[] = ["PENDING", "RUNNING", "SUCCESS"];

export function timestampFolderName(timestamp: string): string {
  return timestamp.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function createRunId(timestamp: string, querySlug: string): string {
  const compactTimestamp = timestampFolderName(timestamp);
  const suffix = randomUUID().replace(/-/g, "").slice(0, 8);
  return `korpus_${compactTimestamp}_${querySlug}_${suffix}`;
}

export function isReusableRun(run: KorpusRun | null): run is KorpusRun {
  return Boolean(run && reusableStatuses.includes(run.status));
}

export async function getReusableRun(
  store: RunStore,
  userEmail: string,
  idempotencyKey: string,
  forceNew: boolean
): Promise<KorpusRun | null> {
  if (forceNew) {
    return null;
  }

  const existingRun = await store.getRunByIdempotencyKey(userEmail, idempotencyKey);
  return isReusableRun(existingRun) ? existingRun : null;
}

export function createPendingRun(input: {
  userEmail: string;
  query: string;
  now: Date;
  idempotencyKey?: string;
}): KorpusRun {
  const normalizedQuery = normalizeQueryForIdempotency(input.query);
  const timestamp = input.now.toISOString();
  const querySlug = createQuerySlug(normalizedQuery);

  return {
    runId: createRunId(timestamp, querySlug),
    userEmail: input.userEmail.trim().toLowerCase(),
    query: input.query.trim().replace(/\s+/g, " "),
    querySlug,
    idempotencyKey:
      input.idempotencyKey ?? createIdempotencyKey(input.userEmail, input.query, input.now),
    status: "PENDING",
    createdAt: timestamp,
    updatedAt: timestamp,
    filesCreated: [],
    warnings: [],
    papersFound: 0,
    papersDeduplicated: 0,
    semanticScholarStatus: "DISABLED",
    semanticScholarRecordsFound: 0,
    semanticScholarRecordsMerged: 0,
    pdfDownloadedCount: 0,
    pdfFailedCount: 0,
    metadataOnlyCount: 0,
    oaMetadataCount: 0,
    closedOrUnknownCount: 0,
    requiresAuthenticationCount: 0,
    patentsFound: 0,
    patentMetadataOnlyCount: 0,
    patentSourceWarnings: [],
    sourceErrors: []
  };
}

export function toGeneratedFileRecord(file: UploadedCorpusFile): GeneratedFileRecord {
  return {
    name: file.fileName,
    driveFileId: file.driveFileId,
    driveUrl: file.driveUrl,
    mimeType: file.mimeType,
    category: file.folderKey,
    notebooklmReady: file.notebooklmReady
  };
}
