import { directMarket, directWallet } from "./desk-direct";
import type { MarketSnap, TokenQuote, WalletScan } from "./desk-types";

export type {
  MarketSnap,
  ResourceRow,
  TokenQuote,
  WalletItem,
  WalletScan,
  WalletTrait,
  Candle,
  TapePoint,
  FleetPeek,
  ProfilePeek,
} from "./desk-types";

type WpBridge = { ajax: string; nonce: string };

function bridge(): WpBridge {
  const wp = window.GALIA_WP;
  if (!wp?.ajax || !wp.nonce) throw new Error("Плагин не передал адрес запроса.");
  return wp;
}

async function post(action: string, fields?: Record<string, string>) {
  const wp = bridge();
  const body = new FormData();
  body.set("action", action);
  body.set("nonce", wp.nonce);
  if (fields) {
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
  }
  const res = await fetch(wp.ajax, { method: "POST", body, credentials: "same-origin" });
  const json = (await res.json()) as { success?: boolean; data?: { message?: string } };
  if (!json.success) throw new Error(json.data?.message || "Запрос к сайту не прошёл");
  return json.data as Record<string, unknown>;
}

function quote(raw: unknown): TokenQuote {
  const row = raw && typeof raw === "object" ? (raw as Partial<TokenQuote>) : {};
  return {
    usd: row.usd ?? null,
    change24h: row.change24h ?? null,
    circulating: row.circulating ?? null,
    totalSupply: row.totalSupply ?? null,
    lockedSupply: row.lockedSupply ?? null,
  };
}

const RENDER_MARKET = "https://bcm4staratlas.onrender.com/api/market";
const RENDER_WALLET = "https://bcm4staratlas.onrender.com/api/wallet-scan";

function withTimeout(work: Promise<Record<string, unknown>>, ms: number): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), ms);
    work.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      () => {
        window.clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

function snapFromPhp(data: Record<string, unknown>): MarketSnap {
  return {
    at: Number(data.at ?? 0),
    orderCount: Number(data.orderCount ?? 0),
    atlas: quote(data.atlas),
    polis: quote(data.polis),
    resources: Array.isArray(data.resources) ? (data.resources as MarketSnap["resources"]) : [],
    ships: Array.isArray(data.ships) ? (data.ships as MarketSnap["ships"]) : [],
    marketShips: Array.isArray(data.marketShips) ? (data.marketShips as MarketSnap["marketShips"]) : [],
    candles: Array.isArray(data.candles) ? (data.candles as MarketSnap["candles"]) : [],
    pairCandles: Array.isArray(data.pairCandles) ? (data.pairCandles as MarketSnap["pairCandles"]) : [],
    polisUsdcCandles: Array.isArray(data.polisUsdcCandles) ? (data.polisUsdcCandles as MarketSnap["polisUsdcCandles"]) : [],
    pairQuotes: data.pairQuotes && typeof data.pairQuotes === "object" ? data.pairQuotes as MarketSnap["pairQuotes"] : undefined,
    solAtlasCandles: Array.isArray(data.solAtlasCandles) ? (data.solAtlasCandles as MarketSnap["solAtlasCandles"]) : [],
    solPolisCandles: Array.isArray(data.solPolisCandles) ? (data.solPolisCandles as MarketSnap["solPolisCandles"]) : [],
    tape: Array.isArray(data.tape) ? (data.tape as MarketSnap["tape"]) : [],
    floors: data.floors && typeof data.floors === "object" ? (data.floors as Record<string, number>) : {},
    note:
      typeof data.note === "string"
        ? data.note
        : "Цифры с Galactic Marketplace через этот сайт. Валюта стакана — ATLAS. Снимки копятся в базе WordPress.",
  };
}

function hasBook(snap: MarketSnap): boolean {
  return snap.resources.some((row) => row.ask != null || row.atlasAsk != null || row.usdcAsk != null)
    || snap.marketShips.some((ship) => ship.usdcAsks.length > 0 || ship.atlasAsks.length > 0);
}

function withBooks(local: MarketSnap, remote: MarketSnap): MarketSnap {
  return {
    ...local,
    ...remote,
    candles: remote.candles?.length ? remote.candles : local.candles,
    polisUsdcCandles: remote.polisUsdcCandles?.length ? remote.polisUsdcCandles : local.polisUsdcCandles,
    pairCandles: remote.pairCandles?.length ? remote.pairCandles : local.pairCandles,
    solAtlasCandles: remote.solAtlasCandles?.length ? remote.solAtlasCandles : local.solAtlasCandles,
    solPolisCandles: remote.solPolisCandles?.length ? remote.solPolisCandles : local.solPolisCandles,
    pairQuotes: remote.pairQuotes?.atlasUsdc != null ? remote.pairQuotes : local.pairQuotes,
    resources: hasBook(remote) ? remote.resources : local.resources,
    ships: hasBook(remote) ? remote.ships : local.ships,
    marketShips: remote.marketShips.some((ship) => ship.usdcAsks.length > 0 || ship.atlasAsks.length > 0)
      ? remote.marketShips
      : local.marketShips,
  };
}

/** The WordPress site's own market (galia_desk_market): read on the server, where Solana answers. */
async function siteMarket(): Promise<MarketSnap | null> {
  const data = await withTimeout(post("galia_desk_market"), 12000).catch(() => null);
  return data && Array.isArray(data.resources) && data.resources.length ? snapFromPhp(data) : null;
}

export async function loadMarket(): Promise<MarketSnap> {
  const remote = renderMarket();
  // BUG-058 (03.12.2026): the public Solana RPC answers 403 to getProgramAccounts from a page, so the browser's own
  // read finds no book at all; every resource then read "—" and opened the USDC book. The site reads them on the server.
  const site = siteMarket();
  const local = await directMarket().catch(() => null);
  const quick = await Promise.race([
    remote,
    new Promise<MarketSnap | null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
  ]);
  if (local && quick && hasBook(quick)) return withBooks(local, quick);
  if (local && hasBook(local)) return local;
  const viaSite = await site;
  if (viaSite && hasBook(viaSite)) return local ? withBooks(local, viaSite) : viaSite;
  const late = await remote;
  if (late && local) return withBooks(local, late);
  if (late) return late;
  if (local) return local;
  if (viaSite) return viaSite;
  throw new Error("Рынок не открылся");
}

export function watchLiveBooks(onSnap: (snap: MarketSnap) => void): () => void {
  let stop = false;
  void renderMarket().then((remote) => {
    if (stop || !remote || !hasBook(remote)) return;
    onSnap(remote);
  });
  return () => {
    stop = true;
  };
}

async function renderMarket(): Promise<MarketSnap | null> {
  try {
    const res = await fetch(RENDER_MARKET, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(55000),
    });
    const text = await res.text();
    if (!text.trim().startsWith("{")) return null;
    const json = JSON.parse(text) as MarketSnap;
    if (!Array.isArray(json.resources) || !json.resources.length) return null;
    return json;
  } catch {
    return null;
  }
}

async function renderWallet(owner: string): Promise<WalletScan> {
  const res = await fetch(RENDER_WALLET, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ owner }),
    signal: AbortSignal.timeout(45_000),
  });
  const json = (await res.json()) as WalletScan & { error?: string };
  if (!res.ok) throw new Error(json.error || `Render wallet API HTTP ${res.status}`);
  if (!json.owner || !Array.isArray(json.items)) throw new Error("Render wallet API вернул неполный ответ.");
  return {
    owner: String(json.owner),
    at: Number(json.at ?? Date.now()),
    items: json.items,
    skippedMeta: Number(json.skippedMeta ?? 0),
    profiles: Array.isArray(json.profiles) ? json.profiles : [],
    rpcWarning: String(json.rpcWarning ?? ""),
    crewHeld: typeof json.crewHeld === "number" ? json.crewHeld : undefined,
    crewPartial: Boolean(json.crewPartial),
    note: String(json.note ?? "Кошелёк прочитан сервером."),
  };
}

export async function scanDeskWallet({ data }: { data: { owner: string } }): Promise<WalletScan> {
  let renderError: Error | null = null;
  try {
    return await renderWallet(data.owner);
  } catch (err) {
    renderError = err instanceof Error ? err : new Error("Render wallet scan failed");
  }

  const direct = await directWallet(data.owner);
  if (direct.items.length || !direct.rpcWarning) return direct;

  const viaSite = await withTimeout(post("galia_desk_wallet", { owner: data.owner }), 12_000);
  if (!viaSite) {
    throw new Error("Сейчас запускаем сервер чтения. Первый запуск может занять 1–3 минуты — повторите попытку позже.");
  }

  const profiles = Array.isArray(viaSite.profiles) ? viaSite.profiles : [];
  return {
    owner: String(viaSite.owner ?? data.owner),
    at: Number(viaSite.at ?? Date.now()),
    items: Array.isArray(viaSite.items) ? (viaSite.items as WalletScan["items"]) : direct.items,
    skippedMeta: Number(viaSite.skippedMeta ?? 0),
    profiles: profiles as WalletScan["profiles"],
    rpcWarning: typeof viaSite.rpcWarning === "string" ? viaSite.rpcWarning : direct.rpcWarning,
    crewHeld: typeof viaSite.crewHeld === "number" ? viaSite.crewHeld : direct.crewHeld,
    crewPartial: Boolean(viaSite.crewPartial ?? direct.crewPartial),
    note: typeof viaSite.note === "string" ? viaSite.note : direct.note,
  };
}

type DeskCells = import("./desk-types").DeskCells;
function cellsFrom(owner: string, raw: Record<string, unknown>): DeskCells {
  if (!Array.isArray(raw.cells)) throw new Error("Кошелёк не прочитался");
  return { owner, sol: Number(raw.sol ?? 0), cells: raw.cells as DeskCells["cells"] };
}
/** The tokens and the SOL of a wallet as Jupiter knows them: open to a page, but without the NFTs. */
async function jupiterCells(owner: string): Promise<DeskCells> {
  const res = await fetch(`https://lite-api.jup.ag/ultra/v1/holdings/${owner}`, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error("Сеть Solana сейчас не отдаёт кошелёк. Повтори через минуту.");
  const json = (await res.json()) as { uiAmount?: number; tokens?: Record<string, Array<{ uiAmount: number; decimals: number }>> };
  return { owner, partial: true, sol: json.uiAmount ?? 0, cells: Object.entries(json.tokens ?? {}).flatMap(([mint, list]) => list.map((x) => ({ mint, amount: x.uiAmount, decimals: x.decimals }))) };
}
/**
 * The tokens of a wallet. Solana does not give this list to a page, so our server on Render is asked: a new one answers with
 * all the cells, an older one with its usual scan, where the NFTs are, and then Jupiter tells the tokens. After it come the
 * site itself (its hosting often cannot reach Solana) and Jupiter alone, which does not know the NFTs.
 */
export async function loadDeskCells({ data }: { data: { owner: string } }): Promise<DeskCells> {
  const { owner } = data;
  try {
    const res = await fetch(RENDER_WALLET, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ owner, cells: true }), signal: AbortSignal.timeout(20_000) });
    const raw = (await res.json()) as Record<string, unknown>;
    if (res.ok && Array.isArray(raw.cells)) return cellsFrom(owner, raw);
    if (res.ok && Array.isArray(raw.items) && !raw.rpcWarning) {
      const nfts = (raw.items as WalletScan["items"]).filter((item) => item.kind === "nft" && item.amount === 1).map((item) => ({ mint: item.mint, amount: 1, decimals: 0 }));
      const tokens = await jupiterCells(owner);
      return { owner, sol: tokens.sol, cells: [...nfts, ...tokens.cells.filter((cell) => !nfts.some((nft) => nft.mint === cell.mint))] };
    }
  } catch {
    /* the next one */
  }
  try {
    return cellsFrom(owner, (await withTimeout(post("galia_desk_cells", { owner }), 9_000)) ?? {});
  } catch {
    return jupiterCells(owner);
  }
}

// The WordPress Desk has no server of ours: what is read by it says so instead of breaking the build of the whole Desk.
const needsServer = async (): Promise<never> => { throw new Error("Это доступно в приложении Galia, не на странице сайта"); };
export const loadCrafting: () => Promise<import("./crafting-core").CraftSnapshot> = needsServer;
export const loadCraftWallet: (input: { data: { owner: string } }) => Promise<import("./crafting-holdings").CraftHoldings> = needsServer;
export const loadSageShipStats: () => Promise<import("./sage-ship-core").SageShipSnapshot> = needsServer;
