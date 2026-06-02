export type DisabledSourceResult = {
  source: "openalex";
  status: "disabled" | "not_implemented";
  enabled: boolean;
  results: never[];
  message: string;
};

export async function searchOpenAlexMetadata(): Promise<DisabledSourceResult> {
  const enabled = process.env.ENABLE_LIVE_SEARCH?.toLowerCase() === "true";

  return {
    source: "openalex",
    status: enabled ? "not_implemented" : "disabled",
    enabled,
    results: [],
    message: enabled
      ? "OpenAlex metadata search is scaffolded but not implemented in milestone 1."
      : "OpenAlex metadata search is disabled."
  };
}
