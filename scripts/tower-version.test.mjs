import test from "node:test";
import assert from "node:assert/strict";
import {readFile, mkdtemp, writeFile, utimes, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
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
test("Tower cache follows content even when size and timestamp do not change",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"bcm-tower-version-"));
  const file=join(dir,"tower.js"),stamp=new Date(1000000000000);
  try{
    await writeFile(file,"abc");await utimes(file,stamp,stamp);
    const a=run(dir,"0.17.170","tower.js");
    assert.equal(a,version+"-0.17.170-"+createHash("sha256").update("abc").digest("hex").slice(0,16));
    await writeFile(file,"xyz");await utimes(file,stamp,stamp);
    const b=run(dir,"0.17.170","tower.js");
    assert.notEqual(a,b);
    assert.equal(b,run(dir,"0.17.170","tower.js"));
    assert.notEqual(b,run(dir,"0.17.171","tower.js"));
  }finally{await rm(dir,{recursive:true,force:true});}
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
