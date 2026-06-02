export type SourceName = "openalex" | "crossref";

export type SourceSearchStatus = "SUCCESS" | "PARTIAL" | "FAILED" | "DISABLED";

export type NormalizedPaperRecord = {
  document_type: "paper";
  title: string;
  identifier: string | null;
  doi: string | null;
  openalex_id: string | null;
  authors_or_inventors: string;
  assignee: null;
  year: number | null;
  source: SourceName;
  source_url: string;
  doi_url: string | null;
  abstract: string | null;
  oa_status: string | null;
  is_oa: boolean | null;
  pdf_url: null;
  download_status: "metadata_only";
  rights_status: "metadata_only" | "open_access_metadata" | "closed_or_unknown_metadata";
  requires_user_authentication: boolean;
  notebooklm_ready: boolean;
  simulated: false;
  error: string | null;
};

export type SourceSearchResult = {
  source: SourceName;
  status: SourceSearchStatus;
  records: NormalizedPaperRecord[];
  errors: string[];
  warnings: string[];
  rawCount?: number;
};
