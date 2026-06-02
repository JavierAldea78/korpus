export type DisabledSourceResult = {
  source: "patents";
  status: "disabled" | "not_implemented";
  enabled: boolean;
  results: never[];
  message: string;
};

export async function searchPatentRecords(): Promise<DisabledSourceResult> {
  const enabled = process.env.ENABLE_PATENT_SEARCH?.toLowerCase() === "true";

  return {
    source: "patents",
    status: enabled ? "not_implemented" : "disabled",
    enabled,
    results: [],
    message: enabled
      ? "Patent search is scaffolded but not implemented in milestone 1."
      : "Patent search is disabled."
  };
}
