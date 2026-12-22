import { useEffect } from "react";
import {
  SensorType,
  useAnimatedSensor,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";

export type SceneLight = {
  /** Light offset, roughly -1..1 on each axis. */
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** Seconds since mount; frozen when the player prefers reduced motion. */
  time: SharedValue<number>;
};

function clampUnit(v: number): number {
  "worklet";
  return Math.max(-1, Math.min(1, v));
}

/**
 * One light for the whole scene. Tilting the phone moves it, measured against
 * however the phone is being held (the rest pose drifts to follow). A slow
 * sway keeps the materials alive on devices with no motion sensor.
 */
export function useSceneLight(active = true): SceneLight {
  const reduceMotion = useReducedMotion();
  const { sensor } = useAnimatedSensor(SensorType.GRAVITY, { interval: 16 });
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const time = useSharedValue(0);
  const restX = useSharedValue<number | null>(null);
  const restY = useSharedValue<number | null>(null);

  const frames = useFrameCallback((frame) => {
    const dt = Math.min(frame.timeSincePreviousFrame ?? 16, 50) / 1000;
    time.value += dt;
    const g = sensor.value;
    if (restX.value === null || restY.value === null) {
      restX.value = g.x;
      restY.value = g.y;
    }
    const drift = Math.min(1, dt * 0.35);
    restX.value += (g.x - restX.value) * drift;
    restY.value += (g.y - restY.value) * drift;

    const targetX = clampUnit((g.x - restX.value) / 3.2) + Math.sin(time.value * 0.7) * 0.16;
    const targetY = clampUnit((g.y - restY.value) / -3.2) + Math.cos(time.value * 0.53) * 0.12;
    const ease = Math.min(1, dt * 9);
    x.value += (targetX - x.value) * ease;
    y.value += (targetY - y.value) * ease;
  }, false);

  const running = active && !reduceMotion;
  useEffect(() => {
    frames.setActive(running);
  }, [frames, running]);

  return { x, y, time };
}
