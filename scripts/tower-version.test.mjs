import test from "node:test";
import assert from "node:assert/strict";
import {readFile, mkdir, mkdtemp, writeFile, utimes, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path,root),"utf8");
const phpFile = fileURLToPath(new URL("mini-sim/tower/bcm-tower.php",root));
const php = await read("mini-sim/tower/bcm-tower.php");
const version = php.match(/define\('BCM_TOWER_VERSION', '([^']+)'\)/)?.[1];
const run = (base,release,relative) => execFileSync("php",["-r",`
define('ABSPATH','/');
define('BCM_MINI_SIM_PATH',$argv[1].'/');
define('BCM_MINI_SIM_VERSION',$argv[2]);
function plugin_dir_url($f){return 'https://fixture.invalid/tower/';}
function trailingslashit($s){return rtrim($s,'/').'/';}
function add_shortcode(...$args){}
require $argv[3];
echo bcm_tower_file_version($argv[4]);
`,base,release,phpFile,relative],{encoding:"utf8"});
const versionedAssets = [
  "tower/assets/js/tower.js",
  "first-planet/wp-dist/first-planet.js",
  "first-planet/wp-dist/first-planet.css",
  "first-planet/loader.js",
];

test("Tower and First Planet cache keys follow each file's content at the same size and timestamp", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bcm-tower-version-"));
  const stamp = new Date(1000000000000);
  try {
    for (const asset of versionedAssets) {
      const file = join(dir, asset);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, "abc");
      await utimes(file, stamp, stamp);
      const before = run(dir, "0.17.170", asset);
      const digest = createHash("sha256").update("abc").digest("hex").slice(0, 16);
      assert.equal(before, version + "-0.17.170-" + digest, asset);
      await writeFile(file, "xyz");
      await utimes(file, stamp, stamp);
      const after = run(dir, "0.17.170", asset);
      assert.notEqual(after, before, asset);
      assert.equal(after, run(dir, "0.17.170", asset), asset);
      assert.notEqual(after, run(dir, "0.17.171", asset), asset);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("Tower eager and lazy URLs share the cache-key producer",async()=>{
  const mini=await read("mini-sim/bcm-mini-sim.php");
  for(const asset of ["tower/assets/js/tower.js","tower/assets/css/tower.css"]){
    const call="bcm_tower_file_version('"+asset+"')";
    assert.ok(mini.includes(call));
    assert.ok(php.includes(call));
  }
  const js=await read("mini-sim/tower/assets/js/tower.js");
  const expr=js.match(/const TOWER_VERSION = ([^;]+);/)?.[1];
  const resolve=new Function("CONFIG","window","return ("+expr+")");
  assert.equal(resolve({version},{}),version);
  assert.equal(resolve({}, {BCMMiniSimConfig:{towerVersion:version}}),version);
  assert.equal(resolve({version:"9.9.9"},{}),"9.9.9");
});
