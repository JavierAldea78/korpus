import { runManifestTests } from "./manifest.test";
import { runQueryExpansionTests } from "./queryExpansion.test";
import { runRightsTests } from "./rights.test";

const testCases = [
  ["query expansion", runQueryExpansionTests],
  ["manifest generation", runManifestTests],
  ["rights reporting", runRightsTests]
] as const;

for (const [name, run] of testCases) {
  run();
  console.log(`ok - ${name}`);
}
