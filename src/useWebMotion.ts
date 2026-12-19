import { useMemo, useState } from 'react';
import { clamp01, easeInOutCubic } from './geometry';
import type { OtpMotion } from './useOtpController';

const initial = { morph: 0, orbit: 0, result: 0, shake: 0 };

export function useWebMotion() {
  const [frame, setFrame] = useState(initial);

  const motion = useMemo<OtpMotion>(() => {
    // The orbit continues independently through the return or collapse tween.
    let orbitFrame = 0;
    let cancelTween: (() => void) | undefined;
    let values = { ...initial };

    function stopOrbit() {
      if (orbitFrame) cancelAnimationFrame(orbitFrame);
      orbitFrame = 0;
    }

    return {
      startOrbit(period) {
        stopOrbit();
        if (period <= 0) return;
        const start = performance.now();
        function rotate(now: number) {
          values.orbit = (Math.max(0, now - start) / period) % 1;
          setFrame({ ...values });
          orbitFrame = requestAnimationFrame(rotate);
        }
        orbitFrame = requestAnimationFrame(rotate);
      },
      stopOrbit,
      animate(channel, to, ms, linear) {
        const from = values[channel];
        if (ms <= 0 || from === to) {
          values[channel] = to;
          setFrame({ ...values });
          return Promise.resolve();
        }
        return new Promise<void>((resolve) => {
          const start = performance.now();
          let id = requestAnimationFrame(tick);
          function tick(now: number) {
            const progress = clamp01((now - start) / ms);
            values[channel] = from + (to - from) * (linear ? progress : easeInOutCubic(progress));
            setFrame({ ...values });
            if (progress < 1) {
              id = requestAnimationFrame(tick);
            } else {
              cancelTween = undefined;
              resolve();
            }
          }
          cancelTween = () => {
            cancelAnimationFrame(id);
            resolve();
          };
        });
      },
      reset() {
        stopOrbit();
        cancelTween?.();
        cancelTween = undefined;
        values = { ...initial };
        setFrame(initial);
      },
      vibrate: (ms) => navigator.vibrate?.(ms),
    };
  }, []);

  return { motion, frame };
}
