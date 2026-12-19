import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { OtpTheme } from './theme';

export type OtpStatus = 'idle' | 'verifying' | 'success' | 'error';

export type OtpAnimatedFieldRef = {
  reset: () => void;
  verify: () => void;
};

export type OtpFieldProps = {
  length?: number;
  autoFocus?: boolean;
  enabled?: boolean;
  theme?: Partial<OtpTheme>;
  hapticFeedback?: boolean;
  testID?: string;
  onVerify: (code: string) => Promise<boolean>;
  onVerified?: (code: string) => void;
  onFailed?: () => void;
  onStatusChanged?: (status: OtpStatus) => void;
  onCodeChange?: (code: string) => void;
};

export type ControllerArgs = OtpFieldProps & {
  length: number;
  theme: OtpTheme;
  reducedMotion: boolean;
  ref?: Ref<OtpAnimatedFieldRef>;
};

export type OtpMotion = {
  animate: (channel: 'morph' | 'shake' | 'success', to: number, ms: number) => Promise<void>;
  startOrbit: (period: number) => void;
  stopOrbit: () => void;
  reset: () => void;
  vibrate: (ms: number) => void;
};

export function useOtpController(args: ControllerArgs, motion: OtpMotion) {
  const [digits, setDigits] = useState('');
  const [status, setStatus] = useState<OtpStatus>('idle');
  const [focused, setFocused] = useState(false);
  const digitsRef = useRef('');
  const statusRef = useRef<OtpStatus>('idle');
  const sequence = useRef(0);
  const latest = useRef(args);
  latest.current = args;

  const changeStatus = useCallback((next: OtpStatus) => {
    statusRef.current = next;
    setStatus(next);
    latest.current.onStatusChanged?.(next);
  }, []);

  const changeDigits = useCallback((next: string) => {
    digitsRef.current = next;
    setDigits(next);
    latest.current.onCodeChange?.(next);
  }, []);

  const reset = useCallback(() => {
    sequence.current++;
    motion.reset();
    changeDigits('');
    changeStatus('idle');
  }, [motion, changeDigits, changeStatus]);

  const verify = useCallback(async () => {
    const { length, enabled, theme, reducedMotion, hapticFeedback } = latest.current;
    if (enabled === false || statusRef.current !== 'idle') return;
    const code = digitsRef.current;
    const complete = code.length === length;
    const seq = ++sequence.current;
    const duration = (ms: number) => reducedMotion ? 0 : ms;

    if (complete) {
      changeStatus('verifying');
      if (seq !== sequence.current) return;
      if (!reducedMotion) motion.startOrbit(theme.orbitPeriodMs);
      // Run the request and the minimum visible animation concurrently.
      const morph = motion.animate('morph', 1, duration(theme.morphDurationMs));
      const hold = new Promise<void>((resolve) => setTimeout(resolve, duration(theme.minVerifyingMs)));
      let verified = false;
      try {
        verified = await latest.current.onVerify(code);
      } catch {
        verified = false;
      }
      await Promise.all([morph, hold]);
      if (seq !== sequence.current) return;
      if (verified) {
        changeStatus('success');
        if (seq !== sequence.current) return;
        if (hapticFeedback) motion.vibrate(20);
        await motion.animate('success', 1, duration(theme.successDurationMs));
        if (seq !== sequence.current) return;
        motion.stopOrbit();
        latest.current.onVerified?.(code);
        return;
      }
    }

    changeStatus('error');
    if (seq !== sequence.current) return;
    if (hapticFeedback) motion.vibrate(40);
    await motion.animate('morph', 0, duration(theme.morphDurationMs));
    if (seq !== sequence.current) return;
    motion.stopOrbit();
    await motion.animate('shake', 1, duration(theme.errorDurationMs));
    if (seq !== sequence.current) return;
    motion.reset();
    if (complete) changeDigits('');
    changeStatus('idle');
    if (complete) latest.current.onFailed?.();
  }, [motion, changeDigits, changeStatus]);

  const onChangeText = useCallback((text: string) => {
    const { length, enabled } = latest.current;
    if (enabled === false || statusRef.current !== 'idle') return;
    const next = text.replace(/\D/g, '').slice(0, length);
    changeDigits(next);
    if (next.length === length && next === digitsRef.current) void verify();
  }, [changeDigits, verify]);

  useImperativeHandle(args.ref, () => ({ reset, verify }), [reset, verify]);

  useEffect(() => () => {
    sequence.current++;
    motion.reset();
  }, [motion]);

  return {
    digits, status, focused, setFocused, onChangeText,
    inputEditable: args.enabled !== false && status === 'idle',
  };
}
