#!/usr/bin/env node
// Run every JavaScript syntax check and Node test group from the Mini-Sim CI workflow.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const wf = readFileSync(".github/workflows/minisim-regression.yml", "utf8");
const checks = [...wf.matchAll(/^\s*node --check (\S+)\s*$/gm)].map((m) => m[1]);
const testGroups = [...wf.matchAll(/^[ \t]*(?:-[ \t]+)?run:[ \t]+node --test[ \t]+(.+)$/gm)]
  .map(([, files]) => files.trim().split(/\s+/));
if (!testGroups.length) {
  console.error("Could not find a node --test step in minisim-regression.yml");
  process.exit(2);
}

let failedChecks = 0;
for (const file of checks) {
  const result = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (result.status !== 0) failedChecks++;
}
console.log(`syntax: ${checks.length - failedChecks}/${checks.length} ok`);

let failedGroups = 0;
for (const files of testGroups) {
  const result = spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" });
  if (result.status !== 0) failedGroups++;
}
console.log(`test groups: ${testGroups.length - failedGroups}/${testGroups.length} ok`);
process.exit(failedChecks || failedGroups ? 1 : 0);
