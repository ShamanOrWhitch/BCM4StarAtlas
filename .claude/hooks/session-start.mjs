#!/usr/bin/env node
import {execFileSync} from "node:child_process";
const root=process.env.CLAUDE_PROJECT_DIR||process.cwd();
const git=(...args)=>{try{return execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","ignore"],timeout:2500}).trim();}catch{return "";}};
const head=git("rev-parse","--short","HEAD"),branch=git("rev-parse","--abbrev-ref","HEAD"),dirty=git("status","--porcelain");
console.log("BCM4SA FLOW — mini-sim/AGENTS.md; independent full-game development, AUDIO FREEZE. Git "+(branch||"?")+" @ "+(head||"?")+(dirty?"; preserve uncommitted work.":"")+". Check fresh main before writing; consult relevant journal entries only.");
