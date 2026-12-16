export function displayAmount(raw: string, decimals: number | undefined): string {
  if (decimals === undefined) return raw + " (raw)";
  const digits = BigInt(raw).toString().padStart(decimals + 1, "0");
  if (!decimals) return digits;
  return digits.slice(0, -decimals) + (("." + digits.slice(-decimals)).replace(/0+$/, "").replace(/\.$/, ""));
}
