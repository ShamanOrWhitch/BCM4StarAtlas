import { encode } from "./orca";

/** Phantom by the common way of the wallets of Solana (Wallet Standard): it takes the ready record as bytes and asks the owner itself. */
type Account = { address: string };
type StandardWallet = {
  name: string;
  accounts?: Account[];
  features?: {
    "standard:connect"?: { connect: () => Promise<{ accounts?: Account[] }> };
    "solana:signMessage"?: { signMessage: (input: { account: Account; message: Uint8Array }) => Promise<Array<{ signature: Uint8Array }>> };
    "solana:signAndSendTransaction"?: { signAndSendTransaction: (input: { account: Account; chain: string; transaction: Uint8Array }) => Promise<Array<{ signature: Uint8Array | string }>> };
  };
};
const wallets: StandardWallet[] = [];
const api = { register: (...list: StandardWallet[]) => (wallets.push(...list), () => {}), get: () => wallets, on: () => () => {} };
if (typeof window !== "undefined") {
  window.addEventListener("wallet-standard:register-wallet", (event) => {
    try {
      (event as CustomEvent<(give: typeof api) => void>).detail(api);
    } catch {
      /* a foreign wallet with its own ways */
    }
  });
  window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: api }));
}
const phantom = () => wallets.find((w) => w.name === "Phantom" && w.features?.["standard:connect"] && w.features["solana:signAndSendTransaction"]);
export const hasPhantom = () => !!phantom();

export async function phantomAddress(): Promise<string> {
  const account = (await phantom()?.features?.["standard:connect"]?.connect())?.accounts?.[0] ?? phantom()?.accounts?.[0];
  if (!account) throw new Error("Phantom не открылся. Открой страницу в браузере, где он стоит");
  return account.address;
}
/** A signature under words, not under money: it only proves whose wallet it is. */
export async function signWords(text: string): Promise<string> {
  const wallet = phantom();
  const account = (await wallet?.features?.["standard:connect"]?.connect())?.accounts?.[0];
  const sign = wallet?.features?.["solana:signMessage"];
  if (!account || !sign) throw new Error("Phantom не открылся");
  const [{ signature }] = await sign.signMessage({ account, message: new TextEncoder().encode(text) });
  return btoa(String.fromCharCode(...signature));
}
export async function signRecord(record: string): Promise<string> {
  const wallet = phantom();
  const account = (await wallet?.features?.["standard:connect"]?.connect())?.accounts?.[0];
  const sign = wallet?.features?.["solana:signAndSendTransaction"];
  if (!account || !sign) throw new Error("Phantom не открылся");
  const [{ signature }] = await sign.signAndSendTransaction({ account, chain: "solana:mainnet", transaction: Uint8Array.from(atob(record), (c) => c.charCodeAt(0)) });
  return typeof signature === "string" ? signature : encode(signature);
}
