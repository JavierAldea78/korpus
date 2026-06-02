import { runIdempotencyTests } from "./idempotency.test";
import { runManifestTests } from "./manifest.test";
import { runQueryExpansionTests } from "./queryExpansion.test";
import { runRightsTests } from "./rights.test";
import { runRunLifecycleTests } from "./runLifecycle.test";

const testCases = [
  ["query expansion", runQueryExpansionTests],
  ["idempotency", runIdempotencyTests],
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
