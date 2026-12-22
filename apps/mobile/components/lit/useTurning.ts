/** Drag to spin and tip a card, tap to turn it over. Always settles on a face. */
import { useCallback, useMemo } from "react";
import { Gesture } from "react-native-gesture-handler";
import {
  cancelAnimation,
  runOnJS,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";

type Options = {
  /** Degrees; multiples of 360 face the front. */
  spin: SharedValue<number>;
  pitch: SharedValue<number>;
  enabled: boolean;
};

export function useTurning({ spin, pitch, enabled }: Options) {
  const reduceMotion = useReducedMotion();
  const spinStart = useSharedValue(0);
  const tick = useCallback(() => void Haptics.selectionAsync(), []);

  const turnOver = useCallback(() => {
    const facing = Math.round(spin.value / 180) * 180;
    spin.value = reduceMotion
      ? facing + 180
      : withSpring(facing + 180, { damping: 17, stiffness: 95 });
    tick();
  }, [reduceMotion, spin, tick]);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(enabled)
      .minDistance(4)
      .onStart(() => {
        cancelAnimation(spin);
        spinStart.value = spin.value;
      })
      .onUpdate((e) => {
        spin.value = spinStart.value + e.translationX * 0.5;
        pitch.value = 18 * Math.tanh(-e.translationY / 130);
      })
      .onEnd((e) => {
        const landing = Math.round((spin.value + e.velocityX * 0.09) / 180) * 180;
        if (landing !== Math.round(spinStart.value / 180) * 180) runOnJS(tick)();
        spin.value = withSpring(landing, {
          damping: 15,
          stiffness: 80,
          velocity: e.velocityX * 0.5,
        });
        pitch.value = withSpring(0, { damping: 11, stiffness: 90 });
      });
    const tap = Gesture.Tap()
      .enabled(enabled)
      .onEnd((_e, success) => {
        if (success) runOnJS(turnOver)();
      });
    return Gesture.Exclusive(pan, tap);
  }, [enabled, pitch, spin, spinStart, tick, turnOver]);

  return { gesture, turnOver };
}
