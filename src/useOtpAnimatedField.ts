import { useMemo } from 'react';
import { Vibration } from 'react-native';
import {
  cancelAnimation,
  Easing,
  runOnJS,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useOtpController, type ControllerArgs, type OtpMotion } from './useOtpController';

function createMotion(
  morph: SharedValue<number>, orbit: SharedValue<number>, shake: SharedValue<number>, result: SharedValue<number>,
): OtpMotion {
  return {
    animate(channel, to, duration, linear) {
      const value = { morph, shake, result }[channel];
      if (duration <= 0) {
        value.value = to;
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        value.value = withTiming(
          to,
          { duration, easing: linear ? Easing.linear : Easing.inOut(Easing.cubic) },
          () => runOnJS(resolve)(),
        );
      });
    },
    startOrbit(duration) {
      orbit.value = 0;
      orbit.value = withRepeat(
        withTiming(1, { duration, easing: Easing.linear }),
        -1, false,
      );
    },
    stopOrbit: () => cancelAnimation(orbit),
    reset() {
      for (const value of [morph, orbit, shake, result]) {
        cancelAnimation(value);
        value.value = 0;
      }
    },
    vibrate: (ms) => Vibration.vibrate(ms),
  };
}

export function useOtpAnimatedField(args: ControllerArgs) {
  const morph = useSharedValue(0);
  const orbit = useSharedValue(0);
  const shake = useSharedValue(0);
  const result = useSharedValue(0);
  const motion = useMemo(() => createMotion(morph, orbit, shake, result), [morph, orbit, shake, result]);
  const field = useOtpController(args, motion);
  return { ...field, morph, orbit, shake, result };
}
