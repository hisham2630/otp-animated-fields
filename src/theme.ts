type OutcomeTheme = {
  warningColor: string;
  connectionErrorColor: string;
  warningDurationMs: number;
  connectionErrorDurationMs: number;
};

// Older callers can still supply a complete theme without the new properties.
export type OtpTheme = Partial<OutcomeTheme> & {
  fillColor: string;
  borderColor: string;
  accentColor: string;
  errorColor: string;
  successColor: string;
  ringColor: string;
  textColor: string;
  boxSize: number;
  gap: number;
  borderRadius: number;
  borderWidth: number;
  glowBlur: number;
  orbitBoxScale: number;
  orbitRadius?: number;
  morphDurationMs: number;
  orbitPeriodMs: number;
  errorDurationMs: number;
  successDurationMs: number;
  minVerifyingMs: number;
  shakeAmplitude: number;
};

export type ResolvedOtpTheme = OtpTheme & OutcomeTheme;

const timings = {
  warningDurationMs: 1000,
  connectionErrorDurationMs: 1100,
  orbitBoxScale: 0.64,
  morphDurationMs: 700,
  orbitPeriodMs: 2600,
  errorDurationMs: 900,
  successDurationMs: 1000,
  minVerifyingMs: 1500,
  shakeAmplitude: 10,
  boxSize: 58,
  gap: 12,
  borderRadius: 16,
  borderWidth: 1.5,
  glowBlur: 18,
} as const;

export const otpThemeDark: ResolvedOtpTheme = {
  fillColor: '#1F1F26',
  borderColor: '#34343E',
  accentColor: '#FF5A3C',
  errorColor: '#FF4D4F',
  successColor: '#2ECC71',
  warningColor: '#F59E0B',
  connectionErrorColor: '#64748B',
  ringColor: 'rgba(255,255,255,0.2)',
  textColor: '#FFFFFF',
  ...timings,
};

export const otpThemeLight: ResolvedOtpTheme = {
  fillColor: '#F4F4F7',
  borderColor: '#DADAE2',
  accentColor: '#FF5A3C',
  errorColor: '#FF4D4F',
  successColor: '#2ECC71',
  warningColor: '#F59E0B',
  connectionErrorColor: '#64748B',
  ringColor: 'rgba(0,0,0,0.14)',
  textColor: '#16161A',
  ...timings,
};

export function resolveTheme(theme?: Partial<OtpTheme>): ResolvedOtpTheme {
  return {
    ...otpThemeLight,
    ...theme,
    warningColor: theme?.warningColor ?? otpThemeLight.warningColor,
    connectionErrorColor: theme?.connectionErrorColor ?? otpThemeLight.connectionErrorColor,
    warningDurationMs: theme?.warningDurationMs ?? timings.warningDurationMs,
    connectionErrorDurationMs: theme?.connectionErrorDurationMs ?? timings.connectionErrorDurationMs,
  };
}
