import type { ResolvedOtpTheme } from './theme';
import type { OtpStatus } from './useOtpController';

function hexRgb(color: string): { r: number; g: number; b: number } | null {
  const hex = color.trim();
  if (!hex.startsWith('#')) return null;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6) return null;
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

/** Flutter `Color.alphaBlend`: src over dst. */
export function alphaBlend(src: string, dst: string, srcAlpha: number): string {
  const s = hexRgb(src);
  const d = hexRgb(dst);
  if (!s || !d) return src;
  const mix = (a: number, b: number) => Math.round(a * srcAlpha + b * (1 - srcAlpha));
  return `rgb(${mix(s.r, d.r)},${mix(s.g, d.g)},${mix(s.b, d.b)})`;
}

export function withAlpha(color: string, alpha: number): string {
  const hex = color.trim();
  if (!hex.startsWith('#')) return color;
  const h = hex.slice(1);
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  if (full.length !== 6) return color;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function boxColors(theme: ResolvedOtpTheme, status: OtpStatus, focused: boolean) {
  let borderColor = theme.borderColor;
  let glow: string | undefined;
  let glowBlur = theme.glowBlur;
  if (status === 'error') {
    borderColor = theme.errorColor;
    glow = withAlpha(theme.errorColor, 0.4);
  } else if (status === 'verifying') {
    borderColor = theme.accentColor;
    glow = withAlpha(theme.accentColor, 0.25);
    glowBlur = theme.glowBlur * 0.7;
  } else if (status === 'success') {
    borderColor = theme.successColor;
    glow = withAlpha(theme.successColor, 0.35);
  } else if (status === 'warning' || status === 'connection-error') {
    borderColor = status === 'warning' ? theme.warningColor : theme.connectionErrorColor;
    glow = withAlpha(borderColor, 0.35);
  } else if (focused) {
    borderColor = theme.accentColor;
    glow = withAlpha(theme.accentColor, 0.45);
  }
  return { borderColor, boxShadow: glow ? `0px 0px ${glowBlur}px ${glow}` : undefined };
}
