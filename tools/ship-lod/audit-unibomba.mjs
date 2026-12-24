// Re-measures the Unibomba station LOD against its source and refreshes the reference report and picture.
// Run after either GLB changes: node tools/ship-lod/audit-unibomba.mjs
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {decodeShip,review} from "./reference-render.mjs";
const at=p=>new URL("../../"+p,import.meta.url),ships="mini-sim/assets/mesh/ships/",qa="art/qa/station-lod/";
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const source=readFileSync(at(ships+"xxsmall/unibomba/unibomba_blue_off.glb")),lod=readFileSync(at(ships+"lod/unibomba_blue_off_lod1.glb"));
const {metrics,bytes}=review(decodeShip(source),decodeShip(lod));
const report=JSON.parse(readFileSync(at(qa+"reference-report.json"),"utf8")),ship=report.ships.unibomba;
ship.sourceBlob=blob(source);ship.lodBlob=blob(lod);ship.metrics=metrics;
writeFileSync(at(qa+"reference-report.json"),JSON.stringify(report,null,2)+"\n");
writeFileSync(at(qa+"unibomba-reference.png"),bytes);
console.log(JSON.stringify(metrics));
