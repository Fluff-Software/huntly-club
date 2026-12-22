/** Backdrop plus the run of ceremonies, one per member. */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ThemedText } from "@/components/ThemedText";
import { MembershipCeremony } from "@/components/membership/MembershipCeremony";
import { LitBackdrop } from "@/components/lit/LitBackdrop";
import { useSceneLight } from "@/components/lit/useSceneLight";
import { FONT } from "@/constants/fieldKit";
import { getMembershipTheme } from "@/constants/membership";
import { hexToRgb } from "@/utils/rgb";
import { useLayoutScale } from "@/hooks/useLayoutScale";
import type { MembershipMember } from "@/utils/membership";

type Props = {
  members: MembershipMember[];
  teamName: string | null | undefined;
  occasion: "first" | "revisit";
  onDone: () => void;
};

export function MembershipStage({ members, teamName, occasion, onDone }: Props) {
  const { scaleW } = useLayoutScale();
  const insets = useSafeAreaInsets();
  const theme = getMembershipTheme(teamName);
  const light = useSceneLight();
  const [index, setIndex] = useState(0);
  const member = members[Math.min(index, members.length - 1)];
  const first = occasion === "first";
  const hasNext = first && index < members.length - 1;

  const colours = useMemo(
    () => ({ dark: hexToRgb(theme.stageDark), glow: hexToRgb(theme.stageGlow) }),
    [theme]
  );
  const handleTucked = useCallback(() => {
    if (hasNext) setIndex((i) => i + 1);
    else onDone();
  }, [hasNext, onDone]);

  // The first opening has nothing to go back to: the account is already set up.
  // On a revisit the modal handles back itself.
  useEffect(() => {
    if (!first) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [first]);

  if (!member) return null;

  return (
    <GestureHandlerRootView style={[styles.fill, { backgroundColor: theme.stageDark }]}>
      <StatusBar style="light" />
      <LitBackdrop light={light} dark={colours.dark} glow={colours.glow} />

      <MembershipCeremony
        key={member.profileId}
        member={member}
        theme={theme}
        light={light}
        occasion={occasion}
        actionLabel={first ? "Keep it in my wallet" : "Put it away"}
        onTucked={handleTucked}
        footer={
          !first && members.length > 1 ? (
            <View style={[styles.switcher, { gap: scaleW(8), marginBottom: scaleW(20) }]}>
              {members.map((m, i) => (
                <Pressable
                  key={m.profileId}
                  onPress={() => setIndex(i)}
                  accessibilityRole="button"
                  accessibilityLabel={`Show ${m.name}'s card`}
                  accessibilityState={{ selected: i === index }}
                  style={{
                    minHeight: scaleW(44),
                    justifyContent: "center",
                    paddingHorizontal: scaleW(18),
                    borderRadius: scaleW(22),
                    backgroundColor:
                      i === index ? "rgba(255,255,255,0.24)" : "rgba(255,255,255,0.08)",
                  }}
                >
                  <ThemedText
                    lightColor={theme.text}
                    darkColor={theme.text}
                    style={{ fontSize: scaleW(16), fontFamily: FONT.displayBold }}
                  >
                    {m.name}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          ) : null
        }
      />

      <Pressable
        onPress={onDone}
        hitSlop={14}
        testID="membership-skip"
        accessibilityRole="button"
        accessibilityLabel={first ? "Skip membership cards" : "Close"}
        style={[styles.skip, { top: insets.top + scaleW(14), right: scaleW(22) }]}
      >
        <ThemedText
          lightColor={theme.textSoft}
          darkColor={theme.textSoft}
          style={{ fontSize: scaleW(16), fontFamily: FONT.displayBold }}
        >
          {first ? "Skip" : "Close"}
        </ThemedText>
      </Pressable>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  skip: { position: "absolute" },
  switcher: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
});
