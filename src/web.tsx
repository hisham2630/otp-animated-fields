import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { alphaBlend, boxColors, withAlpha } from './colors';
import {
  boxTransform, clamp01, digitSize, easeOutBack, innerRingRadius, outerRingRadius,
  resolveGeometry, ringFade, rowHeight, rowWidth,
} from './geometry';
import { resolveTheme } from './theme';
import { iconFrame, iconStrokes, strokeProgress, type IconKind } from './outcomeIcon';
import { normalizeOtpDigits, useOtpController, type OtpAnimatedFieldRef, type OtpFieldProps } from './useOtpController';
import { useWebMotion } from './useWebMotion';

export { otpThemeLight, otpThemeDark, type OtpTheme } from './theme';
export type { OtpAnimatedFieldRef, OtpInputRejection, OtpStatus, OtpVerifyResult } from './useOtpController';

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

// Cache path data so only the drawing progress changes on each frame.
function svgStrokes(kind: IconKind) {
  return iconStrokes[kind].map(({ points, ...stroke }) => ({
    ...stroke,
    points: points.map(p => `${p.x},${p.y}`).join(' '),
  }));
}

const paths = { warning: svgStrokes('warning'), 'connection-error': svgStrokes('connection-error') };

function OutcomeIcon({ kind, color, radius, time }: {
  kind: IconKind;
  color: string;
  radius: number;
  time: number;
}) {
  const { scale, glow } = iconFrame(kind, time);
  return (
    <div style={{ ...circle(radius), transform: `scale(${scale})` }}>
      <div style={{
        ...circle(radius * 1.5), opacity: glow,
        background: `radial-gradient(${withAlpha(color, 0.3)}, transparent 72%)`,
      }} />
      <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ position: 'relative' }}
        stroke={color} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {paths[kind].map(({ points, start, end, width }, index) => {
          const t = strokeProgress(time, start, end);
          return (
            <polyline key={index} points={points}
              strokeWidth={width} opacity={Math.min(1, t * 5)} pathLength="1"
              strokeDasharray="1" strokeDashoffset={1 - t} />
          );
        })}
      </svg>
    </div>
  );
}

export const OtpAnimatedField = forwardRef<OtpAnimatedFieldRef, OtpAnimatedFieldProps>(
  function OtpAnimatedField(props, ref) {
    const { length = 6, enabled = true } = props;
    const theme = useMemo(() => resolveTheme(props.theme), [props.theme]);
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
    const { morph, orbit, shake, result } = frame;
    const { rings, scale } = ringFade(morph, result);
    const inner = innerRingRadius(g);
    const outer = outerRingRadius(g);
    const checkScale = easeOutBack(clamp01((result - 0.3) / 0.45));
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
              const { x, y, scale, opacity } = boxTransform(g, index, morph, orbit, shake, result);
              const digit = digits[index];
              const active = field.focused && inputEditable && Math.min(caret, digits.length, length - 1) === index;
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
                  color: theme.textColor, fontSize: digitSize(g), fontWeight: 600, lineHeight: 1,
                }}>
                  {digit ? (
                    <span key={digit} ref={reducedMotion ? undefined : pop}>{digit}</span>
                  ) : active && (
                    <span key={reducedMotion ? 'still' : 'blink'} ref={reducedMotion ? undefined : blink} style={{
                      height: side * 0.4, width: 2, borderRadius: 1, backgroundColor: theme.textColor,
                    }} />
                  )}
                </div>
              );
            })}
            {(status === 'warning' || status === 'connection-error') && (
              <OutcomeIcon kind={status} radius={inner * 0.7} time={result}
                color={status === 'warning' ? theme.warningColor : theme.connectionErrorColor} />
            )}
            {status === 'success' && result > 0 && (
              <svg viewBox="0 0 100 100" style={{
                ...circle(inner * 0.7), transform: `scale(${checkScale})`,
                border: `2px solid ${theme.successColor}`,
                backgroundColor: withAlpha(theme.successColor, 0.16),
              }}>
                <path d="M29 51 L44 66 L73 35" fill="none" stroke={theme.successColor}
                  strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round"
                  opacity={clamp01((result - 0.55) / 0.45)} />
              </svg>
            )}
          </div>
          <span role="status" aria-atomic="true" style={{
            position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)',
          }}>{field.announcement}</span>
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
            onClick={event => {
              if (g.columns === length || !inputEditable || event.detail !== 1) return;
              // The single autofill input covers both rows. Map a tap to its visual slot.
              const input = event.currentTarget;
              const rect = input.getBoundingClientRect();
              const second = event.clientY - rect.top >= rect.height / 2;
              const count = second ? length - g.columns : g.columns;
              const x = (event.clientX - rect.left) / rect.width - 0.5;
              const col = Math.floor(count / 2 + x * rowWidth(g) / (side + g.gap));
              const index = (second ? g.columns : 0) + Math.max(0, Math.min(count - 1, col));
              const position = Math.min(index, digits.length);
              input.setSelectionRange(position, position);
              setCaret(position);
            }}
            onKeyDown={(event) => {
              if (props.autoVerify === false && event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (!event.repeat) void field.verify();
              }
            }}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? digits.length)}
            onChange={(event) => {
              const input = event.currentTarget;
              setCaret(input.selectionStart ?? input.value.length);
              field.onChangeText(input.value);
            }}
            onPaste={(event) => {
              const code = normalizeOtpDigits(event.clipboardData.getData('text'));
              if (code.length >= length) {
                event.preventDefault();
                field.onChangeText(code);
              }
            }}
            style={{
              position: 'absolute', top: (g.height - rowHeight(g)) / 2, left: (g.width - rowWidth(g)) / 2,
              width: rowWidth(g), height: rowHeight(g), opacity: 0, cursor: inputEditable ? 'text' : 'default',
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
