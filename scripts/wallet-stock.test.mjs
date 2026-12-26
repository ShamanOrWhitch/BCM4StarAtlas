// IDEA-160, D3. Owner 26.12.2026: "есть оригинальные данные… по Solana Wallet, а есть то, что мы придумываем… могут
// быть похожи по названию". The wallet's stock is read only and has its own count; the game's stock is another one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const A = "A".repeat(43), B = "B".repeat(43);
function core(store = new Map()) {
  const ctx = vm.createContext({ console, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"), ctx);
  return { D: ctx.BCMShipDamage, store };
}
function weld(D) { // 18 HP of a small ship = 18 toolkits
  D.setShip({ id: "s", size: "small" });
  D.part("hold-low").condition = 40;
  for (let t = 0; t < 10; t += 0.1) D.repair("hold-low", 0.1);
}

test("each wallet has its own tally; going back to the first one does not give its toolkits again", () => {
  const { D } = core();
  D.cargo().toolkits = 0;
  D.setWalletToolkits(120, A); weld(D);
  assert.equal(D.walletLeft(), 102);
  D.setWalletToolkits(50, B);
  assert.equal(D.walletLeft(), 50, "the second wallet pays for the first one's repair");
  D.setWalletToolkits(120, A);
  assert.equal(D.walletLeft(), 102, "the first wallet's tally was forgotten");
});

test("the tallies live through a reload, and the save has no wallet address", () => {
  const { D, store } = core();
  D.cargo().toolkits = 0;
  D.setWalletToolkits(120, A); weld(D); D.setWalletToolkits(50, B); D.save();
  const again = core(store).D;
  assert.equal(again.walletLeft(), 50);
  assert.ok(again.isWallet(B) && !again.isWallet(A));
  again.setWalletToolkits(120, A);
  assert.equal(again.walletLeft(), 102);
  assert.ok(![...store.values()].some((v) => v.includes(A) || v.includes(B)), "an address was written into the save");
});

test("a save from before keeps its tally for the first wallet that is read", () => {
  const { D, store } = core();
  D.setShip({ id: "s", size: "small" }); D.save();
  for (const [k, v] of store) { const s = JSON.parse(v); if (s.cargo) { s.cargo = { toolkits: 0, wallet: 100, walletSpent: 40 }; store.set(k, JSON.stringify(s)); } }
  const old = core(store).D;
  assert.equal(old.walletLeft(), 60);
  old.setWalletToolkits(100, A);
  assert.equal(old.walletLeft(), 60);
});

test("the wallet never becomes the game's stock, and the game's stock never becomes the wallet's", () => {
  const { D } = core();
  const hold = D.cargo().toolkits;
  D.setWalletToolkits(500, A);
  assert.equal(D.cargo().toolkits, hold);
  D.addToolkits(5, "wreck");
  assert.equal(D.cargo().wallet, 500);
  assert.equal(D.cargo().toolkits, hold + 5);
});

test("the wallet's resources are found by mint, not by name", () => {
  const ctx = vm.createContext({ console, URLSearchParams, AbortSignal });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/crew-wallet.js"), ctx);
  const rows = ctx.BCMCrewWallet.stockOf([
    { mint: "foodQJAztMzX1DKpLaiounNe2BDMds5RNuPC6jsNrDG", name: "Food", amount: 1200 },
    { mint: "fake", name: "Food", amount: 9 },
  ]);
  assert.deepEqual([...rows].map((r) => [r.id, r.amount]), [["food", 1200], ["fuel", 0], ["ammo", 0], ["toolkit", 0]]);
  assert.equal(ctx.BCMCrewWallet.stockOf(null).length, 4);
});

test("Galia hands the wallet's resources over, and the game takes them for that wallet", () => {
  assert.match(read("src/lib/galia-play.ts"), /inventory: ready\.inventory/);
  assert.match(read("mini-sim/assets/js/mini-sim.js"), /toolkitsFromInventory\(detail\.inventory\), detail\.owner/);
});

test("warp charge is not called by the token's name", () => {
  const warp = read("mini-sim/assets/js/deep-space-warp.js");
  assert.doesNotMatch(warp, /"[^"\n]*(ТОПЛИВ|NOT ENOUGH FUEL|Fuel replenished)[^"\n]*"/);
  assert.match(warp, /ЗАРЯД WARP/);
});
