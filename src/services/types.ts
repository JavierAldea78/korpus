export type CorpusFolderKey =
  | "readme"
  | "manifest"
  | "papersOpenAccess"
  | "papersMetadataOnly"
  | "patents"
  | "briefing";

export type DriveItemMetadata = {
  id: string;
  name: string;
  url: string;
  mimeType?: string;
};

export type CorpusFolderStructure = {
  root: DriveItemMetadata;
  query: DriveItemMetadata;
  run: DriveItemMetadata;
  folders: Record<CorpusFolderKey, DriveItemMetadata>;
};

export type CorpusRunContext = {
  runId: string;
  query: string;
  querySlug: string;
  timestamp: string;
  timestampFolderName: string;
  expandedQueries: string[];
  folderStructure: CorpusFolderStructure;
};

export type CorpusFilePlan = {
  key: string;
  fileName: string;
  relativePath: string;
  folderKey: CorpusFolderKey;
  mimeType: string;
  content: string;
  notebooklmReady: boolean;
};

export type UploadedCorpusFile = CorpusFilePlan & {
  driveFileId: string;
  driveUrl: string;
};
