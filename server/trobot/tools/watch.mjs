/* The alarm clock at Render (the owner, 30.12.2026: GitHub wakes the robots of the site twice a day, "that is too little"). It lives in the free service of
   BCM4StarAtlas: every quarter of an hour one round of shift.mjs; every ten minutes it knocks at its own door, or Render puts it to sleep.
   The secret is made up by Render itself and never leaves it: the site knows only the open half of the key, the page of the clock shows it. */
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { shift } from "./shift.mjs";
const SITE = process.env.TROBOT_SITE || "https://walkingyog.com", Q = 9e5, b = (x) => Buffer.from(x).toString("base64url");
export function keyOf(seed) { const secret = createPrivateKey({ key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), createHash("sha256").update("trobot-watch:" + seed).digest()]), format: "der", type: "pkcs8" }); return { secret, open: createPublicKey(secret).export({ format: "jwk" }).x }; }
export function passOf(key, now = Date.now()) { const t = Math.floor(now / 1000), m = b(JSON.stringify({ alg: "EdDSA", kid: "render" })) + "." + b(JSON.stringify({ iss: "trobot-render", aud: SITE + "/trobot/", nbf: t - 30, exp: t + 300 })); return m + "." + b(sign(null, Buffer.from(m), key.secret)); }
/** What the page of the clock shows: nothing secret. */
export const state = { key: null, since: null, rounds: 0, good: null, last: null, error: null };
let on = false;
export function watch({ seed, self, round = shift, wait = setTimeout }) {
  if (on || !seed) return state; on = true; const key = keyOf(seed); state.key = key.open; state.since = new Date().toISOString();
  const go = async () => { try { const r = await round(async () => passOf(key), () => {}); state.last = r; state.good = new Date().toISOString(); state.error = null; } catch (e) { state.error = String(e.message).slice(0, 160); } state.rounds += 1; wait(go, Q - (Date.now() % Q) + 25000).unref?.(); };
  const knock = async () => { if (self) await fetch(self + "/trobot-watch", { signal: AbortSignal.timeout(20000) }).catch(() => {}); wait(knock, 6e5).unref?.(); };
  wait(go, 15000).unref?.(); wait(knock, 6e5).unref?.(); return state;
}
