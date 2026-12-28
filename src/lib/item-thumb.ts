import { assetUrl } from "./asset-url";
import HAVE from "@/data/item-thumbs.json";

const have = new Set<string>(HAVE);

/** The small picture of a ship or a resource that comes with the desk (tools/item-thumbs.mjs): about 15 KB instead of 700 from Star Atlas. */
export function itemThumb(mint: string | undefined, other: string): string {
  return mint && have.has(mint) ? assetUrl(`/item-thumbs/${mint}.webp`) : other;
}
