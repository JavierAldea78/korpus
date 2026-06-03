import type { NormalizedPaperRecord } from "./types";

export type UnpaywallResolution = {
  is_oa: boolean;
  oa_status: string;
  best_oa_location: {
    url_for_pdf: string | null;
    host_type: string | null;
    license: string | null;
    evidence: string | null;
    repository_institution: string | null;
  } | null;
  best_pdf_url: string | null;
  host_type: string | null;
  license: string | null;
  repository_institution: string | null;
  evidence_url: string | null;
  resolved_at: string;
  error?: string;
};

export type UnpaywallBatchResult = {
  source: "unpaywall";
  status: "SUCCESS" | "PARTIAL" | "FAILED" | "DISABLED" | "DISABLED_WITH_WARNING";
  recordsChecked: number;
  oaConfirmedCount: number;
  eligibleForDownloadCount: number;
  requiresAuthenticationCount: number;
  skippedNoDoiCount: number;
  errorsCount: number;
  warnings: string[];
  errors: string[];
};

export async function resolveUnpaywallForDoi(params: {
  doi: string;
  email: string;
}): Promise<UnpaywallResolution> {
  const { doi, email } = params;
  const encodedDoi = encodeURIComponent(doi);
  const url = `https://api.unpaywall.org/v2/${encodedDoi}?email=${encodeURIComponent(email)}`;

  try {
    const response = await fetch(url);
    if (response.status === 404) {
      return {
        is_oa: false,
        oa_status: "NOT_FOUND",
        best_oa_location: null,
        best_pdf_url: null,
        host_type: null,
        license: null,
        repository_institution: null,
        evidence_url: null,
        resolved_at: new Date().toISOString()
      };
    }

    if (!response.ok) {
      throw new Error(`Unpaywall API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const bestLocation = data.best_oa_location || null;

    return {
      is_oa: !!data.is_oa,
      oa_status: data.oa_status || "unknown",
      best_oa_location: bestLocation
        ? {
            url_for_pdf: bestLocation.url_for_pdf || null,
            host_type: bestLocation.host_type || null,
            license: bestLocation.license || null,
            evidence: bestLocation.evidence || null,
            repository_institution: bestLocation.repository_institution || null
          }
        : null,
      best_pdf_url: data.best_oa_location?.url_for_pdf || null,
      host_type: data.best_oa_location?.host_type || null,
      license: data.best_oa_location?.license || null,
      repository_institution: data.best_oa_location?.repository_institution || null,
      evidence_url: data.best_oa_location?.evidence || null,
      resolved_at: new Date().toISOString()
    };
  } catch (error) {
    return {
      is_oa: false,
      oa_status: "error",
      best_oa_location: null,
      best_pdf_url: null,
      host_type: null,
      license: null,
      repository_institution: null,
      evidence_url: null,
      resolved_at: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

export async function resolveUnpaywallForPapers(params: {
  papers: NormalizedPaperRecord[];
  email?: string;
  enabled: boolean;
}): Promise<UnpaywallBatchResult> {
  const { papers, email, enabled } = params;

  const result: UnpaywallBatchResult = {
    source: "unpaywall",
    status: "SUCCESS",
    recordsChecked: 0,
    oaConfirmedCount: 0,
    eligibleForDownloadCount: 0,
    requiresAuthenticationCount: 0,
    skippedNoDoiCount: 0,
    errorsCount: 0,
    warnings: [],
    errors: []
  };

  if (!enabled) {
    result.status = "DISABLED";
    return result;
  }

  if (!email) {
    result.status = "DISABLED_WITH_WARNING";
    result.warnings.push("UNPAYWALL_EMAIL is missing. OA resolution skipped.");
    return result;
  }

  const papersWithDoi = papers.filter((p) => !!p.doi);
  result.skippedNoDoiCount = papers.length - papersWithDoi.length;

  for (const paper of papersWithDoi) {
    result.recordsChecked++;
    const resolution = await resolveUnpaywallForDoi({ doi: paper.doi!, email });

    if (resolution.error) {
      result.errorsCount++;
      result.errors.push(`DOI ${paper.doi}: ${resolution.error}`);
      paper.unpaywall_is_oa = false;
      paper.unpaywall_oa_status = "error";
      paper.requires_user_authentication = true;
      result.requiresAuthenticationCount++;
      continue;
    }

    paper.unpaywall_is_oa = resolution.is_oa;
    paper.unpaywall_oa_status = resolution.oa_status;
    paper.unpaywall_best_pdf_url = resolution.best_pdf_url || undefined;
    paper.unpaywall_host_type = resolution.host_type || undefined;
    paper.unpaywall_license = resolution.license || undefined;

    if (resolution.oa_status === "NOT_FOUND") {
      paper.eligible_for_pdf_download = false;
      paper.download_status = "metadata_only";
      paper.rights_status = "closed_or_unknown_metadata";
      paper.requires_user_authentication = true;
      result.warnings.push(`DOI ${paper.doi}: Unpaywall metadata not found (404)`);
      result.requiresAuthenticationCount++;
      continue;
    }

    // Eligibility logic
    const isEligible =
      resolution.is_oa &&
      !!resolution.best_pdf_url &&
      resolution.oa_status !== "closed" &&
      resolution.oa_status !== "unknown";

    paper.eligible_for_pdf_download = isEligible;
    paper.requires_user_authentication = !isEligible;

    if (resolution.is_oa) {
      result.oaConfirmedCount++;
    }
    if (isEligible) {
      result.eligibleForDownloadCount++;
    }
    if (paper.requires_user_authentication) {
      result.requiresAuthenticationCount++;
    }
  }

  if (result.errorsCount > 0) {
    result.status = result.errorsCount === result.recordsChecked ? "FAILED" : "PARTIAL";
  }

  return result;
}
