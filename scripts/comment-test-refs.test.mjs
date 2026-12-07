// A comment may not claim test coverage it cannot point at (CLAUDE.md, «Комментарии о покрытии»; Dr Fable's review
// of 07.12.2026). The Warp mirror in deep-space-warp.js said "проверяется тестом" for nine versions while no such test
// existed. Two rules, checked over every tracked code file:
//   1. a test path named in a comment (scripts/….test.mjs, …-probe.mjs, ….test.ts) is a tracked file;
//   2. a comment that says it is tested ("проверяется тестом", "tested in node", "covered by a test" …) names the path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TEST_PATH = /(?:scripts|tools|src|mini-sim)\/[\w./-]*?(?:\.test\.(?:mjs|js|ts)|-probe\.mjs)/g;
const VAGUE = /провер(?:яется|ено|ит)\s+тест|сверя(?:ется|ет)\s+тест|покрыт[оа]?\s+тест|см\.\s+тест|(?:checked|covered|verified)\s+by\s+(?:a\s+|the\s+)?tests?\b|tested\s+in\s+node/i;
const COMMENT = /(?:\/\/|\/\*|^\s*\*|^\s*#)(.*)$/;

/** Problems in one file's text: [line, message]. */
export function commentProblems(text, known) {
  const out = [];
  text.split("\n").forEach((line, i) => {
    const c = line.match(COMMENT);
    if (!c) return;
    const paths = [...c[1].matchAll(TEST_PATH)].map((m) => m[0]);
    for (const p of paths) if (!known.has(p)) out.push([i + 1, `names ${p}, which is not in the repository`]);
    if (VAGUE.test(c[1]) && !paths.length) out.push([i + 1, `claims a test without its path: "${c[1].trim().slice(0, 90)}"`]);
  });
  return out;
}

test("the check itself catches a phantom test and a vague claim", () => {
  const known = new Set(["scripts/real.test.mjs"]);
  const phantom = " * Совпадение с настоящим модулем проверяется тестом, чтобы списки не";
  assert.equal(commentProblems(phantom, known).length, 1, "the pre-0.17.8 Warp mirror comment is not caught");
  assert.equal(commentProblems("// pure; tested in node.", known).length, 1);
  assert.equal(commentProblems("// see scripts/gone.test.mjs", known).length, 1);
  assert.deepEqual(commentProblems("// tested in scripts/real.test.mjs", known), []);
  assert.deepEqual(commentProblems("const s = 'tested in node';", known), [], "code outside comments is not read");
});

test("every comment that speaks of a test names a test that exists", () => {
  const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  const known = new Set(files);
  const code = files.filter((f) => /\.(?:m?js|cjs|ts|tsx|php)$/.test(f) && !/(?:^|\/)(?:node_modules|wp-dist|dist|vendor)\/|\.min\.js$/.test(f));
  assert.ok(code.length > 100, "the repository's code files were not listed");
  const problems = [];
  for (const f of code) {
    if (f === "scripts/comment-test-refs.test.mjs") continue; // its own examples
    for (const [line, msg] of commentProblems(readFileSync(ROOT + f, "utf8"), known)) problems.push(`${f}:${line} ${msg}`);
  }
  assert.deepEqual(problems, []);
});
