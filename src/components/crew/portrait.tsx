import { cardOf, type Crew, type Species } from "@/data/crew";
import { assetUrl } from "@/lib/asset-url";

export function portraitSrc(c: Crew) {
  const card = cardOf(c);
  if (card) return assetUrl(card);
  const female = c.sex === "Female";
  const key: Record<Species, string> = {
    "High Punaab": female ? "high-punaab-female" : "high-punaab-male",
    "Profound Punaab": female ? "profound-punaab-female" : "profound-punaab-male",
    Sogmian: female ? "sogmian-female" : "sogmian-male",
    Human: female ? "human-female" : "human-male",
    Ustur: c.sex === "Body 2" ? "ustur-body2" : "ustur-body1",
    Mierese: female ? "mierese-female" : "mierese-male",
  };
  return assetUrl(`/portraits/${key[c.species]}.jpg`);
}

function glyph(c: Crew) {
  if (c.ustur) return c.ustur.replace(".", "").slice(0, 2).toUpperCase();
  // Some family names begin with a sign of their own (𐎏 Outro): the letter after it is taken.
  const [a = "", b = ""] = [c.given, c.family].map((word) => /\p{L}/u.exec(word.replace(/[\u{10000}-\u{10ffff}]/gu, ""))?.[0] ?? "");
  return (a + (b || (c.given[1] ?? ""))).toUpperCase();
}

export function CrewPortrait({ crew, size = "md" }: { crew: Crew; size?: "sm" | "md" | "lg" }) {
  const dim = size === "lg" ? "size-20" : size === "sm" ? "size-10" : "size-12";
  const type = size === "lg" ? "text-xs" : "text-[9px]";
  return (
    <span className={`relative inline-flex shrink-0 overflow-hidden rounded-md bg-surface-2 ${dim}`} aria-hidden>
      <img src={portraitSrc(crew)} alt="" loading="lazy" decoding="async" className="size-full object-cover object-top" />
      <span
        className={`absolute right-0 bottom-0 left-0 bg-bg/70 px-0.5 text-center font-display font-semibold tracking-wide text-fg ${type}`}
      >
        {glyph(crew)}
      </span>
    </span>
  );
}
