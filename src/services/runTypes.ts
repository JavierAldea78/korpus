export type KorpusRunStatus = "PENDING" | "RUNNING" | "SUCCESS" | "FAILED";

export type GeneratedFileRecord = {
  name: string;
  driveFileId?: string;
  driveUrl?: string;
  mimeType: string;
  category: string;
  notebooklmReady: boolean;
};

export type KorpusRun = {
  runId: string;
  userEmail: string;
  query: string;
  querySlug: string;
  idempotencyKey: string;
  status: KorpusRunStatus;
  createdAt: string;
  updatedAt: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  filesCreated: GeneratedFileRecord[];
  error?: string;
  warnings: string[];
  papersFound: number;
  papersDeduplicated: number;
  semanticScholarStatus: string;
  semanticScholarRecordsFound: number;
  semanticScholarRecordsMerged: number;
  pdfDownloadedCount: number;
  pdfFailedCount: number;
  metadataOnlyCount: number;
  oaMetadataCount: number;
  closedOrUnknownCount: number;
  requiresAuthenticationCount: number;
  patentsFound: number;
  patentMetadataOnlyCount: number;
  patentSourceWarnings: string[];
  sourceErrors: string[];
};

export interface RunStore {
  getRun(runId: string): Promise<KorpusRun | null>;
  getRunByIdempotencyKey(userEmail: string, idempotencyKey: string): Promise<KorpusRun | null>;
  createRun(run: KorpusRun): Promise<void>;
  updateRun(runId: string, patch: Partial<KorpusRun>): Promise<void>;
}
