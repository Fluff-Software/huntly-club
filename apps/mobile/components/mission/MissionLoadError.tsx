import React from "react";
import { StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import { FKButton } from "@/components/fieldkit";
import { FK, TYPE } from "@/constants/fieldKit";

interface MissionLoadErrorProps {
  message: string | null;
  onRetry: () => void;
  dark?: boolean;
}

/** Shown when a mission screen has nothing to show: try again, or go back to the list. */
export function MissionLoadError({ message, onRetry, dark }: MissionLoadErrorProps) {
  const router = useRouter();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: dark ? FK.ink : FK.moss }]}>
      <StatusBar style={dark ? "light" : "dark"} />
      <Text style={[TYPE.body, styles.message, dark && { color: FK.white }]}>
        {message ?? "We couldn't find that mission."}
      </Text>
      <FKButton label="Try again" icon="refresh" onPress={onRetry} onDark={dark} style={styles.button} />
      <FKButton label="Back to Missions" variant="link" onPress={() => router.replace("/(tabs)/missions")} onDark={dark} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "center", paddingHorizontal: 22 },
  message: { textAlign: "center" },
  button: { marginTop: 22, marginBottom: 6 },
});
