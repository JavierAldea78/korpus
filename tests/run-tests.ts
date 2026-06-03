import { runIdempotencyTests } from "./idempotency.test";
import { runManifestTests } from "./manifest.test";
import { runOpenAlexTests } from "./openalex.test";
import { runPaperRecordsTests } from "./paperRecords.test";
import { runQueryExpansionTests } from "./queryExpansion.test";
import { runRightsTests } from "./rights.test";
import { runRunLifecycleTests } from "./runLifecycle.test";
import { runUnpaywallTests } from "./unpaywall.test";
import { runPdfDownloaderTests } from "./pdfDownloader.test";
import { runPatentTests } from "./patents.test";
import { runSemanticScholarTests } from "./semanticScholar.test";

const testCases = [
  ["query expansion", runQueryExpansionTests],
  ["idempotency", runIdempotencyTests],
  ["openalex normalization", runOpenAlexTests],
  ["unpaywall resolution", runUnpaywallTests],
  ["pdf download", runPdfDownloaderTests],
  ["semantic scholar metadata", runSemanticScholarTests],
  ["patent metadata", runPatentTests],
  ["paper records", runPaperRecordsTests],
  ["run lifecycle", runRunLifecycleTests],
  ["manifest generation", runManifestTests],
  ["rights reporting", runRightsTests]
] as const;

async function main() {
  for (const [name, run] of testCases) {
    await run();
    console.log(`ok - ${name}`);
  }
}

void main();
