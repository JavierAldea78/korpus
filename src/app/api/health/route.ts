import { NextResponse } from "next/server";
import { getAppName, getCapabilities, getMissingGoogleConfig } from "@/lib/env";

export const runtime = "nodejs";

export function GET() {
  const capabilities = getCapabilities();

  return NextResponse.json({
    status: "ok",
    app: getAppName(),
    liveSearchEnabled: capabilities.liveSearchEnabled,
    pdfDownloadEnabled: capabilities.pdfDownloadEnabled,
    patentSearchEnabled: capabilities.patentSearchEnabled,
    googleAuthConfigured: getMissingGoogleConfig().length === 0
  });
}
