import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import type { OtpTheme, ResolvedOtpTheme } from './theme';

export type OtpPreservableOutcome = 'error' | 'warning' | 'connection-error';
type Outcome = 'success' | OtpPreservableOutcome;
export type OtpVerifyResult = boolean | Outcome;
export type OtpStatus = 'idle' | 'verifying' | Outcome;
export type OtpInputRejection = {
  type: 'too-long';
  expectedLength: number;
  actualLength: number;
};

// A keyboard delivers one digit at a time, including fast scanner input.
const TYPING_PAUSE_MS = 300;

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
  /** Fixed code length, ignored in dynamic mode. Defaults to 6. */
  length?: number;
  /** Grow with the PIN and verify only on explicit submission. Defaults to false. */
  dynamicLength?: boolean;
  /** Minimum number of digits to submit in dynamic mode. Defaults to 1. */
  minLength?: number;
  /** Maximum number of digits in dynamic mode. Defaults to 16. */
  maxLength?: number;
  autoFocus?: boolean;
  autoVerify?: boolean;
  /** Return to editing with the submitted digits after these unsuccessful outcomes. */
  preserveCodeOn?: readonly OtpPreservableOutcome[];
  enabled?: boolean;
  theme?: Partial<OtpTheme>;
  hapticFeedback?: boolean;
  testID?: string;
  onVerify: (code: string) => Promise<OtpVerifyResult>;
  onVerified?: (code: string) => void;
  onFailed?: () => void;
  onInputRejected?: (reason: OtpInputRejection) => void;
  onWarning?: () => void;
  onConnectionError?: () => void;
  onStatusChanged?: (status: OtpStatus) => void;
  onCodeChange?: (code: string) => void;
};

export type ControllerArgs = OtpFieldProps & {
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
  const { dynamicLength = false, length = 6 } = args;
  const minLength = dynamicLength ? args.minLength ?? 1 : length;
  const maxLength = dynamicLength ? args.maxLength ?? 16 : length;
  if (dynamicLength && (!Number.isSafeInteger(minLength) || !Number.isSafeInteger(maxLength) ||
    minLength < 1 || maxLength < minLength)) {
    throw new RangeError('Dynamic length requires positive integers with minLength <= maxLength');
  }
  const autoVerify = !dynamicLength && args.autoVerify !== false;
  const [digits, setDigits] = useState('');
  // Each recovery requests focus once, even for consecutive failures of the same PIN.
  const [recovery, setRecovery] = useState<{ code: string } | null>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [status, setStatus] = useState<OtpStatus>('idle');
  const [announcement, setAnnouncement] = useState('');
  const [focused, setFocused] = useState(false);
  const digitsRef = useRef('');
  const statusRef = useRef<OtpStatus>('idle');
  const sequence = useRef(0);
  const pendingInput = useRef<{ timer: ReturnType<typeof setTimeout>; overflow?: number } | null>(null);
  const cancelHold = useRef<(() => void) | null>(null);
  const config = { ...args, dynamicLength, minLength, maxLength, autoVerify };
  const latest = useRef(config);
  useLayoutEffect(() => { latest.current = config; });

  const recover = useCallback((code: string) => {
    setRecovery({ code });
    setSelection({ start: code.length, end: code.length });
  }, []);

  const changeStatus = useCallback((next: OtpStatus, message = announcements[next]) => {
    statusRef.current = next;
    setStatus(next);
    if (next !== 'idle') setAnnouncement(message);
    latest.current.onStatusChanged?.(next);
  }, []);

  const changeDigits = useCallback((next: string) => {
    digitsRef.current = next;
    setDigits(next);
    latest.current.onCodeChange?.(next);
  }, []);

  const cancelInput = useCallback(() => {
    if (pendingInput.current) clearTimeout(pendingInput.current.timer);
    pendingInput.current = null;
  }, []);

  const cancel = useCallback(() => {
    sequence.current++;
    cancelInput();
    cancelHold.current?.();
    motion.reset();
  }, [cancelInput, motion]);

  const reset = useCallback(() => {
    cancel();
    setRecovery(null);
    setSelection({ start: 0, end: 0 });
    setAnnouncement('');
    changeDigits('');
    changeStatus('idle');
  }, [cancel, changeDigits, changeStatus]);

  // Only a change of challenge invalidates a request. The display can resize on every edit.
  const previous = useRef({ dynamicLength, minLength, maxLength });
  useLayoutEffect(() => {
    const prev = previous.current;
    if (prev.dynamicLength === dynamicLength && prev.minLength === minLength && prev.maxLength === maxLength) return;
    previous.current = { dynamicLength, minLength, maxLength };
    reset();
  }, [dynamicLength, minLength, maxLength, reset]);

  const playError = useCallback(async (seq: number, cause: 'failed' | 'incomplete' | OtpInputRejection) => {
    const { theme, reducedMotion, hapticFeedback, onInputRejected, dynamicLength } = latest.current;
    const rejection = typeof cause === 'object' ? cause : null;
    changeStatus('error', rejection
      ? `Expected ${dynamicLength ? 'at most ' : ''}${rejection.expectedLength} ${rejection.expectedLength === 1 ? 'digit' : 'digits'}, but received ${rejection.actualLength}.`
      : announcements.error);
    if (seq !== sequence.current) return;
    if (rejection) onInputRejected?.(rejection);
    if (seq !== sequence.current) return;
    if (hapticFeedback) motion.vibrate(40);
    if (!rejection) {
      await motion.animate('morph', 0, reducedMotion ? 0 : theme.morphDurationMs);
      if (seq !== sequence.current) return;
      motion.stopOrbit();
    }
    await motion.animate('shake', 1, reducedMotion ? 0 : theme.errorDurationMs);
    if (seq !== sequence.current) return;
    motion.reset();
    if (cause === 'failed') {
      if (latest.current.preserveCodeOn?.includes('error')) recover(digitsRef.current);
      else changeDigits('');
    }
    if (seq !== sequence.current) return;
    changeStatus('idle');
    if (cause === 'failed' && seq === sequence.current) latest.current.onFailed?.();
  }, [motion, changeDigits, changeStatus, recover]);

  const verify = useCallback(async () => {
    const { minLength, maxLength, enabled, theme, reducedMotion, hapticFeedback } = latest.current;
    if (enabled === false || statusRef.current !== 'idle' || pendingInput.current?.overflow) return;
    cancelInput();
    const code = digitsRef.current;
    const complete = code.length >= minLength && code.length <= maxLength;
    const seq = ++sequence.current;
    const duration = (ms: number) => reducedMotion ? 0 : ms;

    if (complete) {
      setRecovery(null);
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
        if (outcome === 'success') {
          latest.current.onVerified?.(code);
          return;
        }
        if (latest.current.preserveCodeOn?.includes(outcome)) {
          // Leave the icon fully drawn while the digits unfold from its center.
          await motion.animate('morph', 0, duration(theme.morphDurationMs));
          if (seq !== sequence.current) return;
          motion.reset();
          recover(code);
          changeStatus('idle');
          if (seq !== sequence.current) return;
        }
        if (outcome === 'warning') latest.current.onWarning?.();
        else latest.current.onConnectionError?.();
        return;
      }
    }

    await playError(seq, complete ? 'failed' : 'incomplete');
  }, [motion, playError, changeStatus, cancelInput, recover]);

  const onChangeText = useCallback((text: string, singleReplacement = false) => {
    const { maxLength, enabled } = latest.current;
    if (enabled === false || statusRef.current !== 'idle') return;
    const next = normalizeOtpDigits(text);
    if (recovery && next === digitsRef.current) return;
    const pending = pendingInput.current;
    const overflow = pending?.overflow ?? 0;
    // A separator after the final typed digit cannot confirm a PIN.
    const typing = singleReplacement || next.length === digitsRef.current.length + 1 ||
      (pending !== null && next === digitsRef.current);
    cancelInput();
    // Native input can report the entire edit again before the clear reaches the UI.
    const actualLength = overflow && next.length <= maxLength ? overflow + next.length : next.length;
    if (actualLength > maxLength) {
      const seq = ++sequence.current;
      setRecovery(null);
      // Clear both the displayed value and the imperative verify() source immediately.
      if (!overflow) changeDigits('');
      if (seq !== sequence.current) return;
      const reject = () => {
        pendingInput.current = null;
        void playError(seq, { type: 'too-long', expectedLength: maxLength, actualLength });
      };
      if (typing) {
        // Count the rest of a typing burst without retaining the rejected PIN.
        pendingInput.current = { overflow: actualLength, timer: setTimeout(reject, TYPING_PAUSE_MS) };
      } else {
        reject();
      }
      return;
    }
    setAnnouncement('');
    changeDigits(next);
    // Deleting and retyping a digit can reconstruct the same submitted PIN.
    if (latest.current.autoVerify && next.length === maxLength && next === digitsRef.current && next !== recovery?.code) {
      if (typing) {
        const timer = setTimeout(() => {
          pendingInput.current = null;
          if (latest.current.autoVerify) void verify();
        }, TYPING_PAUSE_MS);
        pendingInput.current = { timer };
      } else {
        void verify();
      }
    }
  }, [cancelInput, changeDigits, playError, recovery, verify]);

  useImperativeHandle(args.ref, () => ({ reset, verify }), [reset, verify]);

  useEffect(() => cancel, [cancel]);

  // Keep an incomplete edit intact during feedback. Only submitted digits orbit and return.
  const submitted = status !== 'idle' && digits.length >= minLength;
  const boxCount = dynamicLength
    ? Math.min(maxLength, submitted ? digits.length : digits.length + 1)
    : length;
  return {
    digits, status, focused, setFocused, onChangeText, verify, announcement, boxCount, autoVerify, maxLength,
    recovery, selection, setSelection,
    inputEditable: args.enabled !== false && status === 'idle',
  };
}
