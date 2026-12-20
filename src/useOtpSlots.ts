import { useState } from 'react';
import type { OtpGeometry } from './geometry';

export const RESIZE_MS = 180;
export const EXIT_MS = 140;

type Slot = { geometry: OtpGeometry; onExit?: () => void };
const empty: Slot[] = [];

/** Each removed slot finishes at its own pace, even during a burst of edits. */
export function useOtpSlots(geometry: OtpGeometry, animateEdits: boolean) {
  const [previous, setPrevious] = useState(empty);
  if (!animateEdits && previous.length) {
    setPrevious(empty);
  } else if (animateEdits && previous[0]?.geometry !== geometry) {
    const visible: Slot[] = Array.from({ length: geometry.length }, (_, index) => ({
      geometry,
      onExit() {
        // An interrupted exit must never remove a slot that has since been reused.
        setPrevious(last => last[index]?.geometry === geometry ? last.slice(0, index) : last);
      },
    }));
    setPrevious(visible.concat(previous.slice(visible.length)));
  }

  const count = animateEdits ? Math.max(geometry.length, previous.length) : geometry.length;
  const active: Slot = { geometry };
  return Array.from({ length: count }, (_, index) => index < geometry.length ? active : previous[index]);
}
