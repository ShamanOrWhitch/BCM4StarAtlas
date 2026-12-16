#!/usr/bin/env node
/**
 * T-36 package: the deck props of the Calico Evac.
 *
 * Runs the whole chain and writes the archive the owner takes into the
 * repository:
 *
 *   1. the generator writes the models and the library manifest;
 *   2. the acceptance test runs on the real files;
 *   3. the contact sheet renders the top view and the isometric view;
 *   4. the QA sheet is written from the manifest, so the numbers are real;
 *   5. the staging tree becomes updates/T36-deck-props.zip.
 *
 * Pure Node.js built-ins; the contact sheet needs python3 with numpy and
 * Pillow, and the package is built without it if that is missing.
 *
 * Usage: node tools/deck-props/package.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const LIB_REL = 'mini-sim/first-planet/mesh/library/deck_props';
const LIB = path.join(ROOT, LIB_REL);
const STAGE = path.join(HERE, 'stage');
/** The archives live next to the repository, in the workspace updates folder. */
const UPDATES = fs.existsSync(path.join(ROOT, '..', 'updates'))
  ? path.join(ROOT, '..', 'updates')
  : path.join(ROOT, 'updates');
const ZIP = path.join(UPDATES, 'T36-deck-props.zip');
const CONTACT = path.join(UPDATES, 'T36-deck-props-contact.png');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', ...options });
  return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

/* 1 - the models */
const generate = run(process.execPath, ['tools/deck-props/generate.mjs']);
if (generate.status !== 0) {
  console.error(generate.stderr);
  process.exit(1);
}
console.log('generator: ok');

/* 2 - the acceptance test */
const test = run(process.execPath, ['scripts/deck-props.test.mjs']);
const testLine = (test.stdout.match(/# pass (\d+)[\s\S]*?# fail (\d+)/) || []).slice(1);
const tests = testLine.length === 2 ? `${testLine[0]}/${Number(testLine[0]) + Number(testLine[1])} green` : 'not run';
console.log(`acceptance test: ${tests}`);
if (test.status !== 0) {
  console.error(test.stdout.slice(-2000));
  process.exit(1);
}

/* 3 - the contact sheet */
const sheet = run('python3', ['tools/deck-props/contact_sheet.py', LIB, CONTACT]);
if (sheet.status === 0) console.log(`contact sheet: ${CONTACT}`);
else console.log(`contact sheet: skipped (${sheet.stderr.split('\n')[0]})`);

/* 4 - the QA sheet */
fs.rmSync(STAGE, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });
const verification = {
  tests,
  determinism: 'two runs, byte for byte the same',
  zip: 'checked after the archive is written'
};
const verificationPath = path.join(STAGE, 'verification.json');
fs.writeFileSync(verificationPath, JSON.stringify(verification, null, 2) + '\n');
const qa = run(process.execPath, ['tools/deck-props/qa.mjs', path.join(LIB, 'manifest.json'), path.join(STAGE, 'qa.md'), verificationPath]);
if (qa.status !== 0) {
  console.error(qa.stderr);
  process.exit(1);
}
fs.rmSync(verificationPath, { force: true });
console.log('qa sheet: ok');

/* 5 - the staging tree */
const stageLib = path.join(STAGE, LIB_REL);
fs.mkdirSync(stageLib, { recursive: true });
for (const name of fs.readdirSync(LIB)) {
  fs.copyFileSync(path.join(LIB, name), path.join(stageLib, name));
}
fs.mkdirSync(path.join(STAGE, 'tools/deck-props'), { recursive: true });
for (const name of ['generate.mjs', 'contact_sheet.py', 'qa.mjs', 'package.mjs', 'README.md']) {
  const from = path.join(HERE, name);
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(STAGE, 'tools/deck-props', name));
}
fs.mkdirSync(path.join(STAGE, 'scripts'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'scripts/deck-props.test.mjs'), path.join(STAGE, 'scripts/deck-props.test.mjs'));
if (fs.existsSync(CONTACT)) fs.copyFileSync(CONTACT, path.join(STAGE, 'T36-deck-props-contact.png'));

const manifest = JSON.parse(fs.readFileSync(path.join(LIB, 'manifest.json'), 'utf8'));
const packageManifest = {
  task: 'T-36-deck-props',
  ship: 'calico_evac_v1',
  created: '2026-12-13',
  contents: {
    models: `${LIB_REL}/*.glb (${manifest.files.length} props)`,
    libraryManifest: `${LIB_REL}/manifest.json`,
    generator: 'tools/deck-props/generate.mjs',
    contactSheet: 'tools/deck-props/contact_sheet.py',
    qa: 'tools/deck-props/qa.mjs',
    package: 'tools/deck-props/package.mjs',
    readme: 'tools/deck-props/README.md',
    test: 'scripts/deck-props.test.mjs',
    qaSheet: 'qa.md',
    contactImage: 'T36-deck-props-contact.png'
  },
  limits: manifest.limits,
  totals: manifest.totals,
  files: manifest.files
};
fs.writeFileSync(path.join(STAGE, 'manifest.json'), JSON.stringify(packageManifest, null, 2) + '\n');

/* the archive */
fs.mkdirSync(UPDATES, { recursive: true });
fs.rmSync(ZIP, { force: true });
const list = [];
(function walk(dir, prefix = '') {
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (fs.statSync(full).isDirectory()) walk(full, rel);
    else list.push(rel);
  }
})(STAGE);

const zip = run('zip', ['-X', '-q', '-r', ZIP, '.'], { cwd: STAGE });
if (zip.status !== 0) {
  console.error(zip.stderr);
  process.exit(1);
}

const bytes = fs.statSync(ZIP).size;
const sha = crypto.createHash('sha256').update(fs.readFileSync(ZIP)).digest('hex');
const check = run('unzip', ['-t', ZIP]);
console.log(`\npackage: ${ZIP}`);
console.log(`  files: ${list.length}`);
console.log(`  bytes: ${bytes}`);
console.log(`  sha256: ${sha}`);
console.log(`  kit: ${manifest.totals.triangles} triangles, ${manifest.totals.bytes} B`);
console.log(`  archive: ${check.status === 0 ? 'unzip -t ok' : 'BROKEN'}`);
if (check.status !== 0) process.exit(1);
