import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { JWT } from "next-auth/jwt";
import { getToken } from "next-auth/jwt";
import { getCapabilities, getMissingGoogleConfig } from "@/lib/env";
import { isAccessTokenExpired, refreshAccessToken } from "@/lib/auth";
import { PublicApiError, logServerError, toPublicApiError } from "@/lib/errors";
import { createInitialCorpusFiles, createManifestFilePlans } from "@/services/corpusFiles";
import {
  createCorpusFolderStructure,
  createDriveClient,
  updateTextFile,
  uploadCorpusFilePlan
} from "@/services/drive";
import { createGeneratedAssetRecord } from "@/services/manifest";
import { createQuerySlug, expandQuery } from "@/services/queryExpansion";
import type { CorpusRunContext, UploadedCorpusFile } from "@/services/types";

export const runtime = "nodejs";

type BuildCorpusBody = {
  query?: unknown;
};

function timestampFolderName(timestamp: string): string {
  return timestamp.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function createRunId(timestamp: string, querySlug: string): string {
  const compactTimestamp = timestampFolderName(timestamp);
  const suffix = randomUUID().replace(/-/g, "").slice(0, 8);
  return `korpus_${compactTimestamp}_${querySlug}_${suffix}`;
}

async function getAccessToken(request: NextRequest): Promise<string> {
  const token = (await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET
  })) as JWT | null;

  if (!token) {
    throw new PublicApiError("Not signed in. Please sign in with Google.", 401, "NOT_SIGNED_IN");
  }

  const usableToken = isAccessTokenExpired(token) ? await refreshAccessToken(token) : token;

  if (usableToken.error || !usableToken.accessToken) {
    throw new PublicApiError("OAuth token expired. Please sign in again.", 401, "OAUTH_TOKEN_EXPIRED");
  }

  return usableToken.accessToken;
}

export async function POST(request: NextRequest) {
  try {
    const missingConfig = getMissingGoogleConfig();
    if (missingConfig.length > 0) {
      throw new PublicApiError(
        `Missing Google client configuration: ${missingConfig.join(", ")}.`,
        500,
        "MISSING_GOOGLE_CLIENT_CONFIGURATION"
      );
    }

    const body = (await request.json().catch(() => ({}))) as BuildCorpusBody;
    const query = typeof body.query === "string" ? body.query.trim().replace(/\s+/g, " ") : "";

    if (!query) {
      throw new PublicApiError("Query empty. Enter an R&D question or research topic.", 400, "QUERY_EMPTY");
    }

    const accessToken = await getAccessToken(request);
    const drive = createDriveClient(accessToken);
    const timestamp = new Date().toISOString();
    const querySlug = createQuerySlug(query);
    const folderStructure = await createCorpusFolderStructure(
      drive,
      querySlug,
      timestampFolderName(timestamp)
    );

    const context: CorpusRunContext = {
      runId: createRunId(timestamp, querySlug),
      query,
      querySlug,
      timestamp,
      timestampFolderName: timestampFolderName(timestamp),
      expandedQueries: expandQuery(query),
      folderStructure
    };

    const initialPlans = createInitialCorpusFiles(context, getCapabilities());
    const uploadedInitialFiles = await Promise.all(
      initialPlans.map((plan) => uploadCorpusFilePlan(drive, context, plan))
    );

    let uploadedFiles: UploadedCorpusFile[] = [...uploadedInitialFiles];
    let records = uploadedFiles.map((file) => createGeneratedAssetRecord(context, file));

    const manifestPlans = createManifestFilePlans(context, uploadedFiles, records);
    const uploadedManifestFiles = await Promise.all(
      manifestPlans.map((plan) => uploadCorpusFilePlan(drive, context, plan))
    );

    uploadedFiles = [...uploadedInitialFiles, ...uploadedManifestFiles];
    records = uploadedFiles.map((file) => createGeneratedAssetRecord(context, file));

    const finalManifestPlans = createManifestFilePlans(context, uploadedFiles, records);
    const finalManifestByKey = new Map(finalManifestPlans.map((plan) => [plan.key, plan]));
    const updatedManifestFiles = await Promise.all(
      uploadedManifestFiles.map((file) => {
        const finalPlan = finalManifestByKey.get(file.key);
        if (!finalPlan) {
          throw new Error(`Missing final manifest plan for ${file.fileName}.`);
        }

        return updateTextFile(drive, file, finalPlan.content);
      })
    );

    const finalUploadedFiles = [...uploadedInitialFiles, ...updatedManifestFiles];

    return NextResponse.json({
      runId: context.runId,
      query,
      driveFolderId: folderStructure.run.id,
      driveFolderUrl: folderStructure.run.url,
      files: finalUploadedFiles.map((file) => ({
        name: file.fileName,
        relativePath: file.relativePath,
        driveFileId: file.driveFileId,
        driveUrl: file.driveUrl,
        notebooklmReady: file.notebooklmReady
      })),
      status: "SUCCESS"
    });
  } catch (error) {
    const publicError = toPublicApiError(error);
    logServerError("Corpus build failed", error);

    return NextResponse.json(
      {
        status: "ERROR",
        code: publicError.code,
        error: publicError.message
      },
      {
        status: publicError.statusCode
      }
    );
  }
}
