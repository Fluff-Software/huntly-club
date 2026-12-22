import React, { useEffect, useRef, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { FK, FONT, RADIUS } from "@/constants/fieldKit";

interface PhotoViewerProps {
  uris: string[];
  /** Photo to open on, or null when the viewer is closed. */
  openAt: number | null;
  onClose: () => void;
  /** Adds a Remove button for the photo on screen. */
  onRemove?: (uri: string) => void;
}

/** Full-screen photos: swipe between them, close, or remove the one on screen. */
export function PhotoViewer({ uris, openAt, onClose, onRemove }: PhotoViewerProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<string>>(null);
  const [index, setIndex] = useState(0);
  const open = openAt != null && uris.length > 0;
  const shown = Math.min(index, uris.length - 1);

  useEffect(() => {
    if (openAt != null) setIndex(openAt);
  }, [openAt]);

  // Rotating changes the page width, so line the current photo back up.
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: shown * width, animated: false });
    // Only on a size change: swiping already leaves the list in the right place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  const handleRemove = () => {
    const uri = uris[shown];
    if (uris.length === 1) onClose();
    else setIndex(Math.min(shown, uris.length - 2));
    onRemove?.(uri);
  };

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={["portrait", "landscape"]}>
      <StatusBar style="light" />
      <View style={styles.root}>
        <FlatList
          ref={listRef}
          data={uris}
          keyExtractor={(uri) => uri}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={openAt ?? 0}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={(e) => setIndex(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)))}
          renderItem={({ item, index: i }) => (
            <Image
              source={{ uri: item }}
              style={{ width, height }}
              contentFit="contain"
              accessibilityLabel={`Photo ${i + 1} of ${uris.length}`}
            />
          )}
        />
        <View style={[styles.bar, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Pressable onPress={onClose} style={styles.round} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close photos">
            <Ionicons name="close" size={26} color={FK.white} />
          </Pressable>
          {uris.length > 1 ? (
            <Text style={styles.count}>
              {shown + 1} of {uris.length}
            </Text>
          ) : null}
          {onRemove ? (
            <Pressable onPress={handleRemove} style={styles.remove} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove this photo">
              <Ionicons name="trash-outline" size={20} color={FK.white} />
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          ) : (
            <View style={{ width: 48 }} />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: FK.ink },
  bar: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: FK.forest, alignItems: "center", justifyContent: "center" },
  count: { fontFamily: FONT.displayBold, fontSize: 16, color: FK.white },
  remove: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 48,
    paddingHorizontal: 18,
    borderRadius: RADIUS.pill,
    backgroundColor: FK.forest,
  },
  removeText: { fontFamily: FONT.displayBold, fontSize: 16, color: FK.white },
});
