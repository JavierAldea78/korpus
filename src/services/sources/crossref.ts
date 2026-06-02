export type DisabledSourceResult = {
  source: "crossref";
  status: "disabled" | "not_implemented";
  enabled: boolean;
  results: never[];
  message: string;
};

export async function searchCrossrefMetadata(): Promise<DisabledSourceResult> {
  const enabled = process.env.ENABLE_LIVE_SEARCH?.toLowerCase() === "true";

  return {
    source: "crossref",
    status: enabled ? "not_implemented" : "disabled",
    enabled,
    results: [],
    message: enabled
      ? "Crossref metadata search is scaffolded but not implemented in milestone 1."
      : "Crossref metadata search is disabled."
  };
}
