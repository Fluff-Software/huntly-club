/** The Me tab's links to the family's things, each one a pocket holding that thing. */
import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useSceneLight } from "@/components/lit/useSceneLight";
import { PocketTile, type PocketLook } from "@/components/me/PocketTile";
import { hexToRgb } from "@/utils/rgb";

const LOOKS = {
  binder: {
    cut: "notch",
    flat: "#2F6545",
    dark: hexToRgb("#28583B"),
    pale: hexToRgb("#4C8C64"),
    thread: hexToRgb("#E9D9A8"),
    weave: 0,
    art: require("@/assets/images/backpack-card-binder.png"),
    artBox: { width: 1, height: 1, top: -0.17, right: -0.01 },
    lean: 0,
  },
  badges: {
    cut: "scoop",
    flat: "#4C8339",
    dark: hexToRgb("#44792F"),
    pale: hexToRgb("#74AD54"),
    thread: hexToRgb("#F4E7CC"),
    weave: 1,
    art: require("@/assets/images/backpack-badges-v2.png"),
    artBox: { width: 0.72, height: 0.86, top: -0.09, right: 0.13 },
    lean: 4,
  },
  journal: {
    cut: "sweep",
    flat: "#446A94",
    dark: hexToRgb("#3B608A"),
    pale: hexToRgb("#6C93BD"),
    thread: hexToRgb("#DCEAF5"),
    weave: 1,
    art: require("@/assets/images/journal-bg.png"),
    artBox: { width: 0.96, height: 0.816, top: -0.02, right: 0.03 },
    lean: 0,
  },
  printables: {
    cut: "slant",
    flat: "#35493F",
    dark: hexToRgb("#2C4238"),
    pale: hexToRgb("#557063"),
    thread: hexToRgb("#D9A441"),
    weave: 0,
    art: require("@/assets/images/backpack-resources.png"),
    artBox: { width: 0.62, height: 0.93, top: -0.1, right: 0.19 },
    lean: -4,
  },
} satisfies Record<string, PocketLook>;

export type MeTile = { key: keyof typeof LOOKS; title: string; sub: string; onPress: () => void };

const GUTTER = 14;
/** The odd tile out spans the row, so the grid never leaves a gap. */
const WIDE_RATIO = 2.1;

export function MeTiles({ tiles }: { tiles: MeTile[] }) {
  const light = useSceneLight(useIsFocused());
  const [width, setWidth] = useState(0);
  const sizes = useMemo(() => {
    const side = Math.floor((width - GUTTER) / 2);
    return { square: { width: side, height: side }, wide: { width, height: Math.round(width / WIDE_RATIO) } };
  }, [width]);

  return (
    <View style={styles.grid} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
      {width > 0
        ? tiles.map((tile, i) => (
            <PocketTile
              key={tile.key}
              title={tile.title}
              sub={tile.sub}
              look={LOOKS[tile.key]}
              light={light}
              size={tiles.length % 2 === 1 && i === tiles.length - 1 ? sizes.wide : sizes.square}
              onPress={tile.onPress}
              testID={`me-${tile.key}`}
            />
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Taller gaps than the rest of the page: the art stands up out of each tile.
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 32, marginTop: 34 },
});
