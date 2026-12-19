import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { alphaBlend, boxColors, withAlpha } from './colors';
import {
  boxTransform, clamp01, easeOutBack, innerRingRadius, outerRingRadius,
  resolveGeometry, ringFade, rowWidth,
} from './geometry';
import { otpThemeLight } from './theme';
import { useOtpController, type OtpAnimatedFieldRef, type OtpFieldProps } from './useOtpController';
import { useWebMotion } from './useWebMotion';

export { otpThemeLight, otpThemeDark, type OtpTheme } from './theme';
export type { OtpAnimatedFieldRef, OtpStatus } from './useOtpController';

export type OtpAnimatedFieldProps = OtpFieldProps & {
  className?: string;
  style?: CSSProperties;
  id?: string;
  name?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  return reduced;
}

function blink(node: HTMLSpanElement | null) {
  node?.animate?.([{ opacity: 1 }, { opacity: 0 }], {
    duration: 520, iterations: Infinity, direction: 'alternate',
  });
}

function pop(node: HTMLSpanElement | null) {
  node?.animate?.([{ transform: 'scale(0.6)' }, { transform: 'scale(1)' }], 180);
}

function circle(radius: number): CSSProperties {
  return {
    position: 'absolute', boxSizing: 'border-box', borderRadius: '50%',
    width: radius * 2, height: radius * 2, top: '50%', left: '50%',
    marginLeft: -radius, marginTop: -radius,
  };
}

export const OtpAnimatedField = forwardRef<OtpAnimatedFieldRef, OtpAnimatedFieldProps>(
  function OtpAnimatedField(props, ref) {
    const { length = 6, enabled = true } = props;
    const theme = useMemo(() => ({ ...otpThemeLight, ...props.theme }), [props.theme]);
    const reducedMotion = useReducedMotion();
    const { frame, motion } = useWebMotion();
    const field = useOtpController({ ...props, length, theme, reducedMotion, ref }, motion);
    const { digits, status, inputEditable } = field;
    const [caret, setCaret] = useState(0);
    const container = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(360);

    useEffect(() => {
      const node = container.current!;
      setWidth(node.clientWidth);
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
      observer.observe(node);
      return () => observer.disconnect();
    }, []);

    const g = useMemo(() => resolveGeometry(length, theme, width), [length, theme, width]);
    const { morph, orbit, shake, success } = frame;
    const { rings, scale } = ringFade(morph, success);
    const inner = innerRingRadius(g);
    const outer = outerRingRadius(g);
    const checkScale = easeOutBack(clamp01((success - 0.3) / 0.45));
    const side = g.boxSize;
    const corner = alphaBlend(theme.accentColor, theme.fillColor, 0.8);

    return (
      <div
        ref={container}
        className={props.className}
        data-testid={props.testID}
        data-status={status}
        style={{ display: 'grid', placeItems: 'center', minWidth: 0, ...props.style }}
      >
        <div dir="ltr" style={{ position: 'relative', width: g.width, height: g.height }}>
          <div aria-hidden="true" style={{ pointerEvents: 'none', userSelect: 'none' }}>
            {rings > 0 && (
              <div style={{ position: 'absolute', inset: 0, opacity: rings, transform: `scale(${scale})` }}>
                <div style={{ ...circle(inner), border: `1px solid ${theme.ringColor}` }} />
                <div style={{
                  ...circle(outer), border: `2px dotted ${theme.accentColor}`,
                  maskImage: 'conic-gradient(rgba(0,0,0,.1), black)',
                  transform: `rotate(${-orbit}turn)`,
                }} />
              </div>
            )}
            {Array.from({ length }, (_, index) => {
              const { x, y, scale, opacity } = boxTransform(g, index, morph, orbit, shake, success);
              const digit = digits[index];
              const active = field.focused && inputEditable && Math.min(caret, digits.length) === index;
              const { borderColor, boxShadow } = boxColors(theme, status, active);
              return (
                <div key={index} style={{
                  position: 'absolute', top: 0, left: 0, display: 'grid', placeItems: 'center',
                  width: side, height: side, boxSizing: 'border-box',
                  transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity,
                  border: `${theme.borderWidth}px solid ${borderColor}`,
                  borderRadius: theme.borderRadius * g.fit, boxShadow,
                  backgroundColor: theme.fillColor,
                  backgroundImage: status === 'verifying'
                    ? `radial-gradient(circle ${side * 1.1}px at 100% 0%, ${corner}, ${theme.fillColor} 70%)`
                    : undefined,
                  color: theme.textColor, fontSize: 24 * g.fit, fontWeight: 600, lineHeight: 1,
                }}>
                  {digit ? (
                    <span key={digit} ref={reducedMotion ? undefined : pop}>{digit}</span>
                  ) : active && (
                    <span ref={reducedMotion ? undefined : blink} style={{
                      height: side * 0.4, width: 2, borderRadius: 1, backgroundColor: theme.textColor,
                    }} />
                  )}
                </div>
              );
            })}
            {success > 0 && (
              <svg viewBox="0 0 100 100" style={{
                ...circle(inner * 0.7), transform: `scale(${checkScale})`,
                border: `2px solid ${theme.successColor}`,
                backgroundColor: withAlpha(theme.successColor, 0.16),
              }}>
                <path d="M29 51 L44 66 L73 35" fill="none" stroke={theme.successColor}
                  strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round"
                  opacity={clamp01((success - 0.55) / 0.45)} />
              </svg>
            )}
          </div>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus={props.autoFocus}
            id={props.id}
            name={props.name}
            aria-label={props['aria-label'] ?? 'One-time code'}
            aria-describedby={props['aria-describedby']}
            aria-busy={status === 'verifying'}
            aria-invalid={status === 'error'}
            disabled={!enabled}
            readOnly={!inputEditable}
            value={digits}
            onFocus={() => field.setFocused(true)}
            onBlur={() => field.setFocused(false)}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? digits.length)}
            onChange={(event) => {
              const input = event.currentTarget;
              setCaret(input.selectionStart ?? input.value.length);
              field.onChangeText(input.value);
            }}
            onPaste={(event) => {
              const code = event.clipboardData.getData('text').replace(/\D/g, '');
              if (code.length >= length) {
                event.preventDefault();
                field.onChangeText(code);
              }
            }}
            style={{
              position: 'absolute', top: (g.height - side) / 2, left: (g.width - rowWidth(g)) / 2,
              width: rowWidth(g), height: side, opacity: 0, cursor: inputEditable ? 'text' : 'default',
              padding: 0, border: 0, margin: 0, font: '16px monospace',
              textIndent: `calc(${side / 2}px - 0.5ch)`,
              letterSpacing: `calc(${side + g.gap}px - 1ch)`,
            }}
          />
        </div>
      </div>
    );
  },
);
