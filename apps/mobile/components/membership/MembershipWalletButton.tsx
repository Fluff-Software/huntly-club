/** The family's wallet on the Me tab. Opens the cards inside it. */
import React, { useMemo, useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { useIsFocused } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import { MembershipCard } from "@/components/membership/MembershipCard";
import { MembershipStage } from "@/components/membership/MembershipStage";
import {
  MembershipWalletBack,
  MembershipWalletPocket,
} from "@/components/membership/MembershipWallet";
import { PressableScale } from "@/components/lit/PressableScale";
import { membershipLayout } from "@/components/membership/layout";
import { useMembershipArt } from "@/components/membership/useMembershipArt";
import { useSceneLight } from "@/components/lit/useSceneLight";
import { getMembershipTheme } from "@/constants/membership";
import { useUser } from "@/contexts/UserContext";
import type { Profile } from "@/services/profileService";
import { toMembershipMember, type MembershipMember } from "@/utils/membership";

const MAX_WALLET_WIDTH = 420;

export function MembershipWalletButton({ profiles }: { profiles: Profile[] }) {
  const { team } = useUser();
  const [width, setWidth] = useState(0);
  const members = useMemo(() => profiles.map(toMembershipMember), [profiles]);
  if (!team || members.length === 0) return null;

  return (
    <View
      style={styles.row}
      onLayout={(e) => setWidth(Math.min(e.nativeEvent.layout.width, MAX_WALLET_WIDTH))}
    >
      {width > 0 ? <Wallet members={members} teamName={team.name} width={width} /> : null}
    </View>
  );
}

function Wallet({
  members,
  teamName,
  width,
}: {
  members: MembershipMember[];
  teamName: string;
  width: number;
}) {
  const [open, setOpen] = useState(false);
  const focused = useIsFocused();
  const theme = getMembershipTheme(teamName);
  const layout = useMemo(() => membershipLayout(width - 32), [width]);
  const member = members[0]!;
  const art = useMembershipArt(member, theme, layout);
  const light = useSceneLight(focused && !open);
  const still = useSharedValue(0);
  const pressedIn = useSharedValue(1);
  const noSweep = useSharedValue(-1);

  const openWallet = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setOpen(true);
  };

  const shared = { theme, layout, light, threadColour: member.colour };

  return (
    <>
      <PressableScale
        onPress={openWallet}
        accessibilityRole="button"
        accessibilityLabel={members.length > 1 ? "Open membership cards" : "Open membership card"}
        testID="me-wallet"
        style={{ width: layout.walletW, height: layout.walletH }}
      >
        {art ? (
          <>
            <MembershipWalletBack relief={art.panel} {...shared} />
            <View style={{ position: "absolute", left: layout.cardInsetX, top: layout.cardInsetY }}>
              <MembershipCard
                front={art.front}
                back={art.back}
                theme={theme}
                layout={layout}
                light={light}
                spin={still}
                pitch={still}
                nameIn={pressedIn}
                sweep={noSweep}
                lift={still}
              />
            </View>
            <MembershipWalletPocket relief={art.pocket} {...shared} />
          </>
        ) : null}
      </PressableScale>
      <Modal
        visible={open}
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <MembershipStage
          members={members}
          teamName={teamName}
          occasion="revisit"
          onDone={() => setOpen(false)}
        />
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center" },
});
