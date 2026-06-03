import { NextResponse } from "next/server";
import { getAppName, getCapabilities, getMissingGoogleConfig, getRunStoreMode } from "@/lib/env";

export const runtime = "nodejs";

export function GET() {
  const capabilities = getCapabilities();

  return NextResponse.json({
    status: "ok",
    app: getAppName(),
    liveSearchEnabled: capabilities.liveSearchEnabled,
    semanticScholarEnabled: capabilities.semanticScholarEnabled,
    pdfDownloadEnabled: capabilities.pdfDownloadEnabled,
    patentSearchEnabled: capabilities.patentSearchEnabled,
    runStoreMode: getRunStoreMode(),
    googleAuthConfigured: getMissingGoogleConfig().length === 0
  });
}
