export type DisabledSourceResult = {
  source: "unpaywall";
  status: "disabled" | "not_implemented";
  enabled: boolean;
  results: never[];
  message: string;
};

export async function resolveUnpaywallOpenAccess(): Promise<DisabledSourceResult> {
  const enabled = process.env.ENABLE_PDF_DOWNLOAD?.toLowerCase() === "true";

  return {
    source: "unpaywall",
    status: enabled ? "not_implemented" : "disabled",
    enabled,
    results: [],
    message: enabled
      ? "Unpaywall OA resolution is scaffolded but not implemented in milestone 1."
      : "Unpaywall OA resolution is disabled."
  };
}
