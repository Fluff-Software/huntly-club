import { useEffect, useMemo, useState } from "react";
import { Skia, useFonts, useImage, type SkImage } from "@shopify/react-native-skia";
import { LIT_FONT_SOURCES } from "@/components/lit/bake";
import { bakeBack, bakeFront, type CardFace } from "@/components/explore/lit/cardFace";
import {
  EXPLORE_CARD_BACK,
  EXPLORE_CARD_BACK_BY_RARITY,
  EXPLORE_CARD_BACK_LOGO,
  EXPLORE_CARD_BG,
  EXPLORE_CARD_BG_BY_RARITY,
  EXPLORE_RARITY_COLORS,
} from "@/constants/exploreBinder";
import type { ExploreCardFaceText } from "@/utils/exploreCardFace";

const PHOTO_TRIES = 3;
const RETRY_MS = 700;

type Photo = { url: string | null; image: SkImage | null; missing: boolean };

function usePhoto(url: string | null): Photo {
  const [photo, setPhoto] = useState<Photo>({ url: null, image: null, missing: false });
  useEffect(() => {
    if (!url) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async (attempt: number) => {
      let image: SkImage | null = null;
      try {
        image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(url));
      } catch {
        // Falls through to a retry.
      }
      if (!live) return;
      if (image || attempt >= PHOTO_TRIES) setPhoto({ url, image, missing: !image });
      else timer = setTimeout(() => void load(attempt + 1), RETRY_MS * attempt);
    };
    void load(1);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [url]);
  if (!url) return { url, image: null, missing: true };
  return photo.url === url ? photo : { url, image: null, missing: false };
}

export type ExploreCardFaces = {
  front: CardFace | null;
  back: CardFace | null;
  photo: SkImage | null;
  /** The front is drawn and its photo has arrived, or never will. */
  ready: boolean;
};

/** Baked faces for one card. Pass null until there is a card to show. */
export function useExploreCardFaces(
  card: { text: ExploreCardFaceText; rarity: string; imageUrl: string | null } | null,
  width: number
): ExploreCardFaces {
  const rarity = card?.rarity ?? "common";
  const colour = EXPLORE_RARITY_COLORS[rarity] ?? "#3B82F6";
  const fonts = useFonts(LIT_FONT_SOURCES);
  const frontBg = useImage(EXPLORE_CARD_BG_BY_RARITY[rarity] ?? EXPLORE_CARD_BG);
  const backBg = useImage(EXPLORE_CARD_BACK_BY_RARITY[rarity] ?? EXPLORE_CARD_BACK);
  const logo = useImage(EXPLORE_CARD_BACK_LOGO);
  const url = card?.imageUrl?.startsWith("http") ? card.imageUrl : null;
  const photo = usePhoto(url);
  const text = card?.text;

  const front = useMemo(
    () =>
      text && fonts && frontBg
        ? bakeFront(width, text, colour, frontBg, fonts, photo.missing)
        : null,
    [text, fonts, frontBg, width, colour, photo.missing]
  );
  const back = useMemo(
    () => (text && backBg && logo ? bakeBack(width, colour, backBg, logo) : null),
    [text, backBg, logo, width, colour]
  );
  return {
    front,
    back,
    photo: photo.image,
    ready: front != null && (photo.image != null || photo.missing),
  };
}
