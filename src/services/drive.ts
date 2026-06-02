import { Readable } from "node:stream";
import { google, type drive_v3 } from "googleapis";
import { getRootFolderName } from "../lib/env";
import type {
  CorpusFolderKey,
  CorpusFolderStructure,
  CorpusRunContext,
  DriveItemMetadata,
  CorpusFilePlan,
  UploadedCorpusFile
} from "./types";

const DRIVE_FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";

type DriveClient = drive_v3.Drive;

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function driveFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${folderId}`;
}

function driveFileUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/view`;
}

function toDriveItemMetadata(file: drive_v3.Schema$File, fallbackUrl: string): DriveItemMetadata {
  if (!file.id || !file.name) {
    throw new Error("Google Drive returned an incomplete file response.");
  }

  return {
    id: file.id,
    name: file.name,
    url: file.webViewLink || fallbackUrl,
    mimeType: file.mimeType || undefined
  };
}

export function createDriveClient(accessToken: string): DriveClient {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({
    access_token: accessToken
  });

  return google.drive({
    version: "v3",
    auth
  });
}

export async function ensureFolder(
  drive: DriveClient,
  name: string,
  parentId?: string
): Promise<DriveItemMetadata> {
  const queryParts = [
    `mimeType='${DRIVE_FOLDER_MIME_TYPE}'`,
    `name='${escapeDriveQueryValue(name)}'`,
    "trashed=false"
  ];

  if (parentId) {
    queryParts.push(`'${escapeDriveQueryValue(parentId)}' in parents`);
  }

  const existing = await drive.files.list({
    q: queryParts.join(" and "),
    spaces: "drive",
    fields: "files(id,name,mimeType,webViewLink)",
    pageSize: 1
  });

  const existingFile = existing.data.files?.[0];
  if (existingFile?.id) {
    return toDriveItemMetadata(existingFile, driveFolderUrl(existingFile.id));
  }

  const created = await drive.files.create({
    requestBody: {
      name,
      mimeType: DRIVE_FOLDER_MIME_TYPE,
      parents: parentId ? [parentId] : undefined
    },
    fields: "id,name,mimeType,webViewLink"
  });

  return toDriveItemMetadata(created.data, driveFolderUrl(created.data.id || ""));
}

export async function createCorpusFolderStructure(
  drive: DriveClient,
  querySlug: string,
  timestampFolderName: string
): Promise<CorpusFolderStructure> {
  const root = await ensureFolder(drive, getRootFolderName());
  const query = await ensureFolder(drive, querySlug, root.id);
  const run = await ensureFolder(drive, timestampFolderName, query.id);

  const folderDefinitions: Array<[CorpusFolderKey, string]> = [
    ["readme", "00_README"],
    ["manifest", "01_MANIFEST"],
    ["papersOpenAccess", "02_PAPERS_OA"],
    ["papersMetadataOnly", "03_PAPERS_METADATA_ONLY"],
    ["patents", "04_PATENTS"],
    ["briefing", "05_BRIEFING"]
  ];

  const folders = Object.fromEntries(
    await Promise.all(
      folderDefinitions.map(async ([key, folderName]) => [
        key,
        await ensureFolder(drive, folderName, run.id)
      ])
    )
  ) as Record<CorpusFolderKey, DriveItemMetadata>;

  return {
    root,
    query,
    run,
    folders
  };
}

export async function uploadTextFile(
  drive: DriveClient,
  parentFolderId: string,
  plan: CorpusFilePlan
): Promise<UploadedCorpusFile> {
  const created = await drive.files.create({
    requestBody: {
      name: plan.fileName,
      parents: [parentFolderId]
    },
    media: {
      mimeType: plan.mimeType,
      body: Readable.from([plan.content])
    },
    fields: "id,name,mimeType,webViewLink"
  });

  if (!created.data.id) {
    throw new Error(`Google Drive did not return a file ID for ${plan.fileName}.`);
  }

  return {
    ...plan,
    driveFileId: created.data.id,
    driveUrl: created.data.webViewLink || driveFileUrl(created.data.id)
  };
}

export async function updateTextFile(
  drive: DriveClient,
  uploadedFile: UploadedCorpusFile,
  content: string
): Promise<UploadedCorpusFile> {
  const updated = await drive.files.update({
    fileId: uploadedFile.driveFileId,
    media: {
      mimeType: uploadedFile.mimeType,
      body: Readable.from([content])
    },
    fields: "id,name,mimeType,webViewLink"
  });

  if (!updated.data.id) {
    throw new Error(`Google Drive did not return a file ID while updating ${uploadedFile.fileName}.`);
  }

  return {
    ...uploadedFile,
    driveUrl: updated.data.webViewLink || driveFileUrl(updated.data.id)
  };
}

export async function uploadBufferFile(
  drive: DriveClient,
  parentFolderId: string,
  fileName: string,
  mimeType: string,
  content: Buffer
): Promise<DriveItemMetadata> {
  const created = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [parentFolderId]
    },
    media: {
      mimeType,
      body: Readable.from(content)
    },
    fields: "id,name,mimeType,webViewLink"
  });

  if (!created.data.id) {
    throw new Error(`Google Drive did not return a file ID for ${fileName}.`);
  }

  return toDriveItemMetadata(created.data, driveFileUrl(created.data.id));
}

export async function uploadCorpusFilePlan(
  drive: DriveClient,
  context: CorpusRunContext,
  plan: CorpusFilePlan
): Promise<UploadedCorpusFile> {
  return uploadTextFile(drive, context.folderStructure.folders[plan.folderKey].id, plan);
}
