import { NextResponse, type NextRequest } from "next/server";
import { getCapabilities, getMissingGoogleConfig } from "@/lib/env";
import { PublicApiError, logServerError, toPublicApiError } from "@/lib/errors";
import { getAuthenticatedDriveRequest } from "@/lib/requestAuth";
import { createInitialCorpusFiles, createManifestFilePlans } from "@/services/corpusFiles";
import {
  createCorpusFolderStructure,
  createDriveClient,
  updateTextFile,
  uploadCorpusFilePlan
} from "@/services/drive";
import { createIdempotencyKey } from "@/services/idempotency";
import { createGeneratedAssetRecord } from "@/services/manifest";
import { expandQuery } from "@/services/queryExpansion";
import {
  createPendingRun,
  getReusableRun,
  timestampFolderName,
  toGeneratedFileRecord
} from "@/services/runLifecycle";
import { getRunStore } from "@/services/runStore";
import type { KorpusRun } from "@/services/runTypes";
import type { CorpusRunContext, UploadedCorpusFile } from "@/services/types";

export const runtime = "nodejs";

type BuildCorpusBody = {
  query?: unknown;
  forceNew?: unknown;
};

function buildRunResponse(run: KorpusRun, reused: boolean) {
  return {
    runId: run.runId,
    status: run.status,
    driveFolderId: run.driveFolderId ?? null,
    driveFolderUrl: run.driveFolderUrl ?? null,
    reused,
    files: run.filesCreated,
    error: run.error ?? null,
    warnings: run.warnings
  };
}

export async function POST(request: NextRequest) {
  const store = getRunStore();
  let activeRun: KorpusRun | null = null;
  let uploadedFiles: UploadedCorpusFile[] = [];
  let runCreated = false;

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
    const forceNew = body.forceNew === true;

    if (!query) {
      throw new PublicApiError("Query empty. Enter an R&D question or research topic.", 400, "QUERY_EMPTY");
    }

    const authenticated = await getAuthenticatedDriveRequest(request);
    const now = new Date();
    const idempotencyKey = createIdempotencyKey(authenticated.userEmail, query, now);
    const reusableRun = await getReusableRun(
      store,
      authenticated.userEmail,
      idempotencyKey,
      forceNew
    );

    if (reusableRun) {
      return NextResponse.json(buildRunResponse(reusableRun, true));
    }

    activeRun = createPendingRun({
      userEmail: authenticated.userEmail,
      query,
      now,
      idempotencyKey
    });

    await store.createRun(activeRun);
    runCreated = true;
    await store.updateRun(activeRun.runId, {
      status: "RUNNING",
      error: undefined
    });
    activeRun = (await store.getRun(activeRun.runId)) ?? activeRun;

    const drive = createDriveClient(authenticated.accessToken);
    const folderStructure = await createCorpusFolderStructure(
      drive,
      activeRun.querySlug,
      timestampFolderName(activeRun.createdAt)
    );

    await store.updateRun(activeRun.runId, {
      driveFolderId: folderStructure.run.id,
      driveFolderUrl: folderStructure.run.url
    });

    const context: CorpusRunContext = {
      runId: activeRun.runId,
      query: activeRun.query,
      querySlug: activeRun.querySlug,
      timestamp: activeRun.createdAt,
      timestampFolderName: timestampFolderName(activeRun.createdAt),
      expandedQueries: expandQuery(query),
      folderStructure
    };

    const initialPlans = createInitialCorpusFiles(context, getCapabilities());
    const uploadedInitialFiles: UploadedCorpusFile[] = [];

    for (const plan of initialPlans) {
      const uploadedFile = await uploadCorpusFilePlan(drive, context, plan);
      uploadedInitialFiles.push(uploadedFile);
      uploadedFiles = [...uploadedInitialFiles];
      await store.updateRun(activeRun.runId, {
        filesCreated: uploadedFiles.map(toGeneratedFileRecord)
      });
    }

    uploadedFiles = [...uploadedInitialFiles];
    let records = uploadedFiles.map((file) => createGeneratedAssetRecord(context, file));

    const manifestPlans = createManifestFilePlans(context, uploadedFiles, records);
    const uploadedManifestFiles: UploadedCorpusFile[] = [];

    for (const plan of manifestPlans) {
      const uploadedFile = await uploadCorpusFilePlan(drive, context, plan);
      uploadedManifestFiles.push(uploadedFile);
      uploadedFiles = [...uploadedInitialFiles, ...uploadedManifestFiles];
      await store.updateRun(activeRun.runId, {
        filesCreated: uploadedFiles.map(toGeneratedFileRecord)
      });
    }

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

    uploadedFiles = [...uploadedInitialFiles, ...updatedManifestFiles];
    await store.updateRun(activeRun.runId, {
      status: "SUCCESS",
      filesCreated: uploadedFiles.map(toGeneratedFileRecord)
    });

    const finalRun = (await store.getRun(activeRun.runId)) ?? activeRun;
    return NextResponse.json(buildRunResponse(finalRun, false));
  } catch (error) {
    const publicError = toPublicApiError(error);
    logServerError("Corpus build failed", error);

    if (activeRun && runCreated) {
      await store.updateRun(activeRun.runId, {
        status: "FAILED",
        error: publicError.message,
        filesCreated: uploadedFiles.map(toGeneratedFileRecord)
      });

      const failedRun = await store.getRun(activeRun.runId);

      return NextResponse.json(
        {
          ...buildRunResponse(failedRun ?? activeRun, false),
          code: publicError.code
        },
        {
          status: publicError.statusCode
        }
      );
    }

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
