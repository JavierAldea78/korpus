import { NextResponse, type NextRequest } from "next/server";
import { getCapabilities, getMissingGoogleConfig } from "@/lib/env";
import { PublicApiError, logServerError, toPublicApiError } from "@/lib/errors";
import { getAuthenticatedDriveRequest } from "@/lib/requestAuth";
import { createInitialCorpusFiles, createManifestFilePlans } from "@/services/corpusFiles";
import {
  createCorpusFolderStructure,
  createDriveClient,
  updateTextFile,
  uploadBufferFile,
  uploadCorpusFilePlan
} from "@/services/drive";
import { createIdempotencyKey } from "@/services/idempotency";
import { createGeneratedAssetRecord } from "@/services/manifest";
import { createPaperManifestRecord, dedupePaperRecords } from "@/services/paperRecords";
import { createPatentManifestRecord, dedupePatentRecords, summarizeTopPatentAssignees } from "@/services/patentRecords";
import { expandQuery } from "@/services/queryExpansion";
import {
  createPendingRun,
  getReusableRun,
  timestampFolderName,
  toGeneratedFileRecord
} from "@/services/runLifecycle";
import { getRunStore } from "@/services/runStore";
import type { KorpusRun } from "@/services/runTypes";
import { createPaperSearchSummary, createPatentSearchSummary } from "@/services/sourceSummary";
import { searchCrossrefPapers } from "@/services/sources/crossref";
import { searchOpenAlexPapers } from "@/services/sources/openalex";
import { searchPatentMetadata } from "@/services/sources/patentsview";
import { searchSemanticScholarPapers, enrichPapersWithSemanticScholar } from "@/services/sources/semanticScholar";
import { resolveUnpaywallForPapers } from "@/services/sources/unpaywall";
import { downloadEligiblePdfs } from "@/services/pdfDownloader";
import type { SourceSearchResult } from "@/services/sources/types";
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
    warnings: run.warnings,
    papersFound: run.papersFound,
    papersDeduplicated: run.papersDeduplicated,
    semanticScholarStatus: run.semanticScholarStatus,
    semanticScholarRecordsFound: run.semanticScholarRecordsFound,
    semanticScholarRecordsMerged: run.semanticScholarRecordsMerged,
    pdfDownloadedCount: run.pdfDownloadedCount,
    pdfFailedCount: run.pdfFailedCount,
    metadataOnlyCount: run.metadataOnlyCount,
    oaMetadataCount: run.oaMetadataCount,
    closedOrUnknownCount: run.closedOrUnknownCount,
    requiresAuthenticationCount: run.requiresAuthenticationCount,
    patentsFound: run.patentsFound,
    patentMetadataOnlyCount: run.patentMetadataOnlyCount,
    patentSourceWarnings: run.patentSourceWarnings,
    sourceErrors: run.sourceErrors
  };
}

function disabledCrossrefResult(): SourceSearchResult {
  return {
    source: "crossref",
    status: "DISABLED",
    records: [],
    errors: [],
    warnings: [],
    rawCount: 0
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

    const capabilities = getCapabilities();
    const openalexResult = await searchOpenAlexPapers({
      query: activeRun.query,
      expandedQueries: context.expandedQueries,
      limit: 50,
      mailto: process.env.OPENALEX_MAILTO?.trim() || undefined
    });
    const crossrefResult = await searchCrossrefPapers({
      query: activeRun.query,
      limit: 50,
      mailto: process.env.OPENALEX_MAILTO?.trim() || undefined,
      enabled: capabilities.crossrefEnabled
    });
    const basePaperRecords = dedupePaperRecords([...openalexResult.records, ...crossrefResult.records]);
    const semanticScholarResult = await searchSemanticScholarPapers({
      query: activeRun.query,
      expandedQueries: context.expandedQueries,
      limit: 50,
      apiKey: process.env.SEMANTIC_SCHOLAR_API_KEY?.trim() || undefined,
      enabled: capabilities.semanticScholarEnabled
    });
    let paperRecords = dedupePaperRecords([...basePaperRecords, ...semanticScholarResult.records]);

    // Enrich papers with Semantic Scholar for additional metadata (citations, influential citations, etc.)
    const enrichmentResult = await enrichPapersWithSemanticScholar({
      papers: paperRecords,
      apiKey: process.env.SEMANTIC_SCHOLAR_API_KEY?.trim() || undefined,
      enabled: capabilities.semanticScholarEnabled
    });

    const semanticScholarNewRecords = Math.max(0, paperRecords.length - basePaperRecords.length);
    const semanticScholarRecordsMerged = Math.max(
      0,
      semanticScholarResult.records.length + enrichmentResult.recordsMerged - semanticScholarNewRecords
    );
    const patentResult = await searchPatentMetadata({
      query: activeRun.query,
      expandedQueries: context.expandedQueries,
      limit: 50,
      enabled: capabilities.patentSearchEnabled
    });
    const patentRecords = dedupePatentRecords(patentResult.records);
    
    const unpaywallResult = await resolveUnpaywallForPapers({
      papers: paperRecords,
      email: process.env.UNPAYWALL_EMAIL?.trim(),
      enabled: capabilities.oaResolutionEnabled
    });

    const pdfResult = await downloadEligiblePdfs(paperRecords, capabilities.pdfDownloadEnabled);

    for (const record of paperRecords) {
      if (record.download_status === "downloaded" && record.pdf_url) {
        const downloadResult = pdfResult.results.find(
          (r) => r.success && r.fileName === record.pdf_url
        );
        if (downloadResult?.content) {
          try {
            const driveFile = await uploadBufferFile(
              drive,
              folderStructure.folders.papersOpenAccess.id,
              downloadResult.fileName!,
              "application/pdf",
              downloadResult.content
            );
            record.drive_file_id = driveFile.id;
            record.drive_url = driveFile.url;
            record.pdf_url = driveFile.url;
          } catch (uploadError) {
            logServerError(`Failed to upload PDF for ${record.title}`, uploadError);
            record.download_status = "failed";
            record.error = `Upload failed: ${uploadError instanceof Error ? uploadError.message : String(uploadError)}`;
          }
        }
      }
    }

    const paperSearchSummary = createPaperSearchSummary({
      liveSearchEnabled: capabilities.liveSearchEnabled,
      oaResolutionEnabled: capabilities.oaResolutionEnabled,
      pdfDownloadEnabled: capabilities.pdfDownloadEnabled,
      openalexResult,
      crossrefResult,
      semanticScholarResult,
      semanticScholarEnrichment: {
        recordsMerged: enrichmentResult.recordsMerged,
        errors: enrichmentResult.errors,
        warnings: enrichmentResult.warnings
      },
      semanticScholarEnabled: capabilities.semanticScholarEnabled,
      semanticScholarRecordsMerged,
      unpaywallResult,
      pdfResult,
      dedupedRecords: paperRecords
    });
    const patentSearchSummary = createPatentSearchSummary({
      patentSearchEnabled: capabilities.patentSearchEnabled,
      patentResult,
      dedupedRecords: patentRecords,
      topAssignees: summarizeTopPatentAssignees(patentRecords)
    });
    const sourceWarnings = [
      ...paperSearchSummary.sourceWarnings,
      ...patentSearchSummary.patentSourceWarnings,
      ...paperSearchSummary.sourceErrors.map((error) => `Source error: ${error}`),
      ...patentSearchSummary.patentSourceErrors.map((error) => `Patent source error: ${error}`)
    ];

    await store.updateRun(activeRun.runId, {
      warnings: sourceWarnings,
      papersFound: paperSearchSummary.papersFound,
      papersDeduplicated: paperSearchSummary.papersDeduplicated,
      semanticScholarStatus: paperSearchSummary.semanticScholarStatus,
      semanticScholarRecordsFound: paperSearchSummary.semanticScholarRecordsFound,
      semanticScholarRecordsMerged: paperSearchSummary.semanticScholarRecordsMerged,
      pdfDownloadedCount: paperSearchSummary.pdfDownloadedCount,
      pdfFailedCount: paperSearchSummary.pdfFailedCount,
      metadataOnlyCount: paperSearchSummary.metadataOnlyCount,
      oaMetadataCount: paperSearchSummary.oaMetadataCount,
      closedOrUnknownCount: paperSearchSummary.closedOrUnknownMetadataCount,
      requiresAuthenticationCount: paperSearchSummary.requiresAuthenticationCount,
      patentsFound: patentSearchSummary.patentRecordsFoundCount,
      patentMetadataOnlyCount: patentSearchSummary.patentMetadataOnlyCount,
      patentSourceWarnings: patentSearchSummary.patentSourceWarnings,
      sourceErrors: [...paperSearchSummary.sourceErrors, ...patentSearchSummary.patentSourceErrors]
    });

    const initialPlans = createInitialCorpusFiles(
      context,
      capabilities,
      paperRecords,
      paperSearchSummary,
      patentRecords,
      patentSearchSummary
    );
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
    let records = [
      ...uploadedFiles.map((file) => createGeneratedAssetRecord(context, file)),
      ...paperRecords.map((paper) => createPaperManifestRecord(context.runId, paper)),
      ...patentRecords.map((patent) => createPatentManifestRecord(context.runId, patent))
    ];

    const manifestPlans = createManifestFilePlans(
      context,
      uploadedFiles,
      records,
      paperRecords,
      paperSearchSummary,
      patentRecords,
      patentSearchSummary
    );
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
    records = [
      ...uploadedFiles.map((file) => createGeneratedAssetRecord(context, file)),
      ...paperRecords.map((paper) => createPaperManifestRecord(context.runId, paper)),
      ...patentRecords.map((patent) => createPatentManifestRecord(context.runId, patent))
    ];

    const finalManifestPlans = createManifestFilePlans(
      context,
      uploadedFiles,
      records,
      paperRecords,
      paperSearchSummary,
      patentRecords,
      patentSearchSummary
    );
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

    // Trigger Órbita DGX ingest (fire-and-forget, no bloquea la respuesta).
    const orbitaIngestUrl = process.env.ORBITA_INGEST_URL?.trim();
    const orbitaIngestSecret = process.env.ORBITA_INGEST_SECRET?.trim() ?? "";
    if (orbitaIngestUrl && activeRun.querySlug) {
      fetch(orbitaIngestUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ corpus: activeRun.querySlug, secret: orbitaIngestSecret }),
      }).catch((err) => logServerError("Orbita ingest trigger failed", err));
    }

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
