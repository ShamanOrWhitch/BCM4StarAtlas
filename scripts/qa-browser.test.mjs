// Owner 25.12.2026: local checks open Brave, never Microsoft Edge.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";

const win = { ProgramFiles: "C:/Program Files" }, brave = "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
test("brave is the installed Brave, Edge is refused, nothing set is Playwright's own Chromium", () => {
  assert.deepEqual(qaBrowser({ ...win, BCM_QA_BROWSER_CHANNEL: "brave" }, (p) => p === brave), { executablePath: brave });
  assert.throws(() => qaBrowser({ ...win, BCM_QA_BROWSER_CHANNEL: "brave" }, () => false), /not installed/);
  for (const channel of ["msedge", "msedge-beta"]) assert.throws(() => qaBrowser({ BCM_QA_BROWSER_CHANNEL: channel }), /Edge is not used/);
  assert.deepEqual(qaBrowser({}), {});
  assert.deepEqual(qaBrowser({ BCM_QA_CHROMIUM_EXECUTABLE: "/x" }), { executablePath: "/x" });
});
test("no script picks a browser past the shared choice or names Edge", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const files = execFileSync("git", ["ls-files", "scripts/*.mjs", "tools/*.mjs"], { cwd: root, encoding: "utf8" }).split("\n").filter((f) => f && !/qa-browser/.test(f));
  assert.ok(files.length > 100);
  for (const f of files) {
    let text; try { text = readFileSync(root + "/" + f, "utf8"); } catch { continue; }
    assert.doesNotMatch(text, /msedge/i, f);
    assert.doesNotMatch(text, /channel\s*:\s*process\.env/, f);
  }
});
