/** Words printed on an Explore card, shared by the binder grid and the lit card. */
import { formatRarityLabel } from "@/utils/exploreBinder";

export type ExploreCardFaceInput = {
  name: string;
  rarity: string;
  description?: string;
  count?: number;
  firstCollectedAt?: string | null;
  collectedBy?: string[];
  collected: boolean;
};

export type ExploreCardFaceText = {
  name: string;
  rarity: string;
  body: string;
  collectedBy: string | null;
  copies: string | null;
  found: string | null;
};

function formatFoundDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString();
}

function formatCollectedBy(names: string[]): string {
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (unique.length <= 1) return unique[0] ?? "";
  if (unique.length === 2) return `${unique[0]} & ${unique[1]}`;
  if (unique.length === 3) return `${unique[0]}, ${unique[1]} & ${unique[2]}`;
  return `${unique.slice(0, 3).join(", ")} + ${unique.length - 3} more`;
}

export function exploreCardFaceText({
  name,
  rarity,
  description = "",
  count = 0,
  firstCollectedAt,
  collectedBy = [],
  collected,
}: ExploreCardFaceInput): ExploreCardFaceText {
  if (!collected) {
    return {
      name: "?????",
      rarity: "UNKNOWN",
      body: "Not discovered yet. Keep exploring to find this card.",
      collectedBy: null,
      copies: null,
      found: null,
    };
  }
  const owners = formatCollectedBy(collectedBy);
  const found = formatFoundDate(firstCollectedAt);
  return {
    name: name.toUpperCase(),
    rarity: formatRarityLabel(rarity).toUpperCase(),
    body: description.trim() || "A discovery from your Explore adventures.",
    collectedBy: owners ? `Collected by ${owners}` : null,
    copies: count > 0 ? (count === 1 ? "1 COPY" : `${count} COPIES`) : null,
    found: found ? `FOUND ${found}` : null,
  };
}
