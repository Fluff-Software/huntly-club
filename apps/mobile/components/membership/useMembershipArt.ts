import { useMemo } from "react";
import { useFonts, useImage, type SkImage } from "@shopify/react-native-skia";
import { LIT_FONT_SOURCES } from "@/components/lit/bake";
import type { MembershipTheme } from "@/constants/membership";
import type { MembershipLayout } from "@/components/membership/layout";
import {
  bakeBackPanel,
  bakeCardBack,
  bakeCardFront,
  bakePocket,
} from "@/components/membership/relief";
import type { MembershipMember } from "@/utils/membership";

export type MembershipArt = {
  front: SkImage;
  back: SkImage;
  pocket: SkImage;
  panel: SkImage;
};

/** Relief maps for one member; null until fonts and badge art have loaded. */
export function useMembershipArt(
  member: MembershipMember,
  theme: MembershipTheme,
  layout: MembershipLayout
): MembershipArt | null {
  const fonts = useFonts(LIT_FONT_SOURCES);
  const badge = useImage(theme.badge);

  const wallet = useMemo(() => {
    if (!fonts || !badge) return null;
    const pocket = bakePocket(layout, badge, fonts);
    const panel = bakeBackPanel(layout);
    return pocket && panel ? { pocket, panel } : null;
  }, [fonts, badge, layout]);

  const card = useMemo(() => {
    if (!fonts || !badge) return null;
    const front = bakeCardFront(layout, member, badge, fonts);
    const back = bakeCardBack(layout, member, theme.teamTitle, badge, fonts);
    return front && back ? { front, back } : null;
  }, [fonts, badge, layout, member, theme.teamTitle]);

  return useMemo(() => (wallet && card ? { ...wallet, ...card } : null), [wallet, card]);
}
