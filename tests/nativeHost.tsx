import { createElement, useImperativeHandle, useState, type Ref } from 'react';

// Render the library's real native component tree. Only the platform hosts and UI
// thread are simulated. Record completion order without recording any input text.
export const host = {
  reduced: false,
  focusCount: 0,
  selection: [0, 0],
  animations: [] as number[],
  focus() { host.focusCount++; },
  setSelection(start: number, end: number) { host.selection = [start, end]; },
};

export function TextInput({ ref, ...props }: { ref: Ref<typeof host> }) {
  useImperativeHandle(ref, () => host, []);
  return createElement('TextInput', props);
}

export const View = 'View';
export const AccessibilityInfo = {
  isReduceMotionEnabled: async () => host.reduced,
  addEventListener: () => ({ remove() {} }),
  announceForAccessibility() {},
};
export const StyleSheet = { create: (styles: object) => styles, absoluteFill: {} };
export const Easing = { inOut: (curve: unknown) => curve };
export const runOnJS = <T,>(fn: T) => fn;
export const useSharedValue = (value: number) => useState(() => ({ value }))[0];
export const useAnimatedStyle = (fn: () => object) => fn();
export const withRepeat = (value: number) => value;
export function cancelAnimation() {}
export function withTiming(value: number, config: { duration: number }, finish?: (done: boolean) => void) {
  if (finish) {
    host.animations.push(config.duration);
    queueMicrotask(() => finish(true));
  }
  return value;
}
export default { View, Text: 'Text' };
