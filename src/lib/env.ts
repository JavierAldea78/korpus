export type KorpusCapabilities = {
  liveSearchEnabled: boolean;
  oaResolutionEnabled: boolean;
  pdfDownloadEnabled: boolean;
  patentSearchEnabled: boolean;
  semanticScholarEnabled: boolean;
  crossrefEnabled: boolean;
};

export type RunStoreMode = "memory" | "firestore";

export function readBooleanEnv(name: string): boolean {
  return process.env[name]?.trim().toLowerCase() === "true";
}

export function getAppName(): string {
  return process.env.KORPUS_APP_NAME?.trim() || "Korpus";
}

export function getRootFolderName(): string {
  return process.env.KORPUS_ROOT_FOLDER_NAME?.trim() || "Korpus";
}

export function getRunStoreMode(): RunStoreMode {
  const mode = process.env.KORPUS_RUN_STORE?.trim().toLowerCase();
  return mode === "firestore" ? "firestore" : "memory";
}

export function getCapabilities(): KorpusCapabilities {
  return {
    liveSearchEnabled: readBooleanEnv("ENABLE_LIVE_SEARCH"),
    oaResolutionEnabled: readBooleanEnv("ENABLE_OA_RESOLUTION"),
    pdfDownloadEnabled: readBooleanEnv("ENABLE_PDF_DOWNLOAD"),
    patentSearchEnabled: readBooleanEnv("ENABLE_PATENT_SEARCH"),
    semanticScholarEnabled: readBooleanEnv("ENABLE_SEMANTIC_SCHOLAR"),
    crossrefEnabled: readBooleanEnv("ENABLE_CROSSREF")
  };
}

export function getMissingGoogleConfig(): string[] {
  const missing: string[] = [];

  if (!process.env.GOOGLE_CLIENT_ID) {
    missing.push("GOOGLE_CLIENT_ID");
  }

  if (!process.env.GOOGLE_CLIENT_SECRET) {
    missing.push("GOOGLE_CLIENT_SECRET");
  }

  if (!process.env.NEXTAUTH_SECRET) {
    missing.push("NEXTAUTH_SECRET");
  }

  if (!process.env.NEXTAUTH_URL) {
    missing.push("NEXTAUTH_URL");
  }

  return missing;
}

export function isGoogleAuthConfigured(): boolean {
  return getMissingGoogleConfig().length === 0;
}
