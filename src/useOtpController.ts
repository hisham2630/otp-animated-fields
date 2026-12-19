import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import type { OtpTheme, ResolvedOtpTheme } from './theme';

type Outcome = 'success' | 'error' | 'warning' | 'connection-error';
export type OtpVerifyResult = boolean | Outcome;
export type OtpStatus = 'idle' | 'verifying' | Outcome;

/** Convert Arabic-Indic and Persian digits before stripping separators. Keep leading zeros. */
export function normalizeOtpDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, digit => String(digit.charCodeAt(0) - 0x06F0))
    .replace(/\D/g, '');
}

const announcements = {
  idle: '',
  verifying: 'Verifying code.',
  success: 'Code verified.',
  error: 'Code verification failed.',
  warning: 'Verification warning.',
  'connection-error': 'Connection error. The code could not be verified.',
};

export type OtpAnimatedFieldRef = {
  reset: () => void;
  verify: () => void;
};

export type OtpFieldProps = {
  length?: number;
  autoFocus?: boolean;
  autoVerify?: boolean;
  enabled?: boolean;
  theme?: Partial<OtpTheme>;
  hapticFeedback?: boolean;
  testID?: string;
  onVerify: (code: string) => Promise<OtpVerifyResult>;
  onVerified?: (code: string) => void;
  onFailed?: () => void;
  onWarning?: () => void;
  onConnectionError?: () => void;
  onStatusChanged?: (status: OtpStatus) => void;
  onCodeChange?: (code: string) => void;
};

export type ControllerArgs = OtpFieldProps & {
  length: number;
  theme: ResolvedOtpTheme;
  reducedMotion: boolean;
  ref?: Ref<OtpAnimatedFieldRef>;
};

export type OtpMotion = {
  animate: (channel: 'morph' | 'shake' | 'result', to: number, ms: number, linear?: boolean) => Promise<void>;
  startOrbit: (period: number) => void;
  stopOrbit: () => void;
  reset: () => void;
  vibrate: (ms: number) => void;
};

export function useOtpController(args: ControllerArgs, motion: OtpMotion) {
  const [digits, setDigits] = useState('');
  const [status, setStatus] = useState<OtpStatus>('idle');
  const [announcement, setAnnouncement] = useState('');
  const [focused, setFocused] = useState(false);
  const digitsRef = useRef('');
  const statusRef = useRef<OtpStatus>('idle');
  const sequence = useRef(0);
  const cancelHold = useRef<(() => void) | null>(null);
  const latest = useRef(args);
  latest.current = args;

  const changeStatus = useCallback((next: OtpStatus) => {
    statusRef.current = next;
    setStatus(next);
    if (next !== 'idle') setAnnouncement(announcements[next]);
    latest.current.onStatusChanged?.(next);
  }, []);

  const changeDigits = useCallback((next: string) => {
    digitsRef.current = next;
    setDigits(next);
    latest.current.onCodeChange?.(next);
  }, []);

  const cancel = useCallback(() => {
    sequence.current++;
    cancelHold.current?.();
    motion.reset();
  }, [motion]);

  const reset = useCallback(() => {
    cancel();
    setAnnouncement('');
    changeDigits('');
    changeStatus('idle');
  }, [cancel, changeDigits, changeStatus]);

  // A code entered for the previous length must never complete the new challenge.
  const previousLength = useRef(args.length);
  useLayoutEffect(() => {
    if (previousLength.current === args.length) return;
    previousLength.current = args.length;
    reset();
  }, [args.length, reset]);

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
      const hold = new Promise<void>((resolve) => {
        const timer = setTimeout(finish, duration(theme.minVerifyingMs));
        function finish() {
          clearTimeout(timer);
          cancelHold.current = null;
          resolve();
        }
        cancelHold.current = finish;
      });
      let outcome: Outcome = 'error';
      try {
        const response = await latest.current.onVerify(code);
        if (response === true || response === 'success') outcome = 'success';
        else if (response === 'warning' || response === 'connection-error') outcome = response;
      } catch {
        // Rejected requests retain the original invalid-code behavior.
      }
      await Promise.all([morph, hold]);
      if (seq !== sequence.current) return;
      if (outcome !== 'error') {
        changeStatus(outcome);
        if (seq !== sequence.current) return;
        if (hapticFeedback && outcome === 'success') motion.vibrate(20);
        const ms = {
          success: theme.successDurationMs,
          warning: theme.warningDurationMs,
          'connection-error': theme.connectionErrorDurationMs,
        }[outcome];
        // The two stroke animations have their own easing on a linear timeline.
        await motion.animate('result', 1, duration(ms), outcome !== 'success');
        if (seq !== sequence.current) return;
        motion.stopOrbit();
        if (outcome === 'success') latest.current.onVerified?.(code);
        else if (outcome === 'warning') latest.current.onWarning?.();
        else latest.current.onConnectionError?.();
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
    if (seq !== sequence.current) return;
    changeStatus('idle');
    if (complete && seq === sequence.current) latest.current.onFailed?.();
  }, [motion, changeDigits, changeStatus]);

  const onChangeText = useCallback((text: string) => {
    const { length, enabled } = latest.current;
    if (enabled === false || statusRef.current !== 'idle') return;
    const next = normalizeOtpDigits(text).slice(0, length);
    setAnnouncement('');
    changeDigits(next);
    if (latest.current.autoVerify !== false && next.length === length && next === digitsRef.current) {
      void verify();
    }
  }, [changeDigits, verify]);

  useImperativeHandle(args.ref, () => ({ reset, verify }), [reset, verify]);

  useEffect(() => cancel, [cancel]);

  return {
    digits, status, focused, setFocused, onChangeText, verify, announcement,
    inputEditable: args.enabled !== false && status === 'idle',
  };
}
