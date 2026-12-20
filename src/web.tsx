import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { alphaBlend, boxColors, withAlpha } from './colors';
import {
  boxTransform, clamp01, digitSize, easeOutBack, innerRingRadius, outerRingRadius,
  resolveGeometry, ringFade, rowHeight, rowOrigin, rowWidth, slotAt,
} from './geometry';
import { resolveTheme } from './theme';
import { iconFrame, iconStrokes, strokeProgress, type IconKind } from './outcomeIcon';
import { normalizeOtpDigits, useOtpController, type OtpAnimatedFieldRef, type OtpFieldProps } from './useOtpController';
import { useWebMotion } from './useWebMotion';
import { EXIT_MS, RESIZE_MS, useOtpSlots } from './useOtpSlots';
import { activeSlot, correctionEdit, slotSelection } from './otpEditing';

export { otpThemeLight, otpThemeDark, type OtpTheme } from './theme';
export type { OtpAnimatedFieldRef, OtpInputRejection, OtpPreservableOutcome, OtpStatus, OtpVerifyResult } from './useOtpController';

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

function Box({ animate, onExit, style, children }: {
  animate: boolean;
  onExit?: () => void;
  style: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!animate) return;
    const node = ref.current!;
    if (!node.animate) {
      onExit?.();
      return;
    }
    const animation = node.animate([{ scale: '0.6', opacity: 0 }, { scale: '1', opacity: 1 }], {
      duration: onExit ? EXIT_MS : RESIZE_MS, direction: onExit ? 'reverse' : 'normal',
      easing: 'ease-out', fill: onExit ? 'forwards' : 'none',
    });
    if (onExit) animation.onfinish = onExit;
    return () => animation.cancel();
  }, [animate, onExit]);
  return <div ref={ref} style={style}>{children}</div>;
}

const resize = ['left', 'top', 'width', 'height', 'border-radius', 'font-size']
  .map(property => `${property} ${RESIZE_MS}ms ease-out`).join(', ');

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

function OutcomeIcon({ kind, color, radius, time, morph }: {
  kind: IconKind;
  color: string;
  radius: number;
  time: number;
  morph: number;
}) {
  const { scale, glow } = iconFrame(kind, time);
  return (
    <div style={{ ...circle(radius), opacity: morph, transform: `scale(${scale * morph})` }}>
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
    const { dynamicLength = false, enabled = true } = props;
    const theme = useMemo(() => resolveTheme(props.theme), [props.theme]);
    const reducedMotion = useReducedMotion();
    const { frame, motion } = useWebMotion();
    const field = useOtpController({ ...props, theme, reducedMotion, ref }, motion);
    const { digits, status, inputEditable, boxCount, recovery, selection, setSelection } = field;
    const correcting = !!recovery;
    const inputRef = useRef<HTMLInputElement>(null);
    const [edit, setEdit] = useState<{ position: number } | null>(null);
    const container = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(360);

    useLayoutEffect(() => {
      const input = inputRef.current;
      if (!recovery || !inputEditable || !input) return;
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    }, [recovery, inputEditable]);

    // A controlled rewrite (normalization or paste) otherwise moves the caret to the end.
    useLayoutEffect(() => {
      if (edit) inputRef.current?.setSelectionRange(edit.position, edit.position);
    }, [edit]);

    function applyEdit(value: string, position: number) {
      const nextCaret = normalizeOtpDigits(value.slice(0, position)).length;
      setSelection({ start: nextCaret, end: nextCaret });
      setEdit({ position: nextCaret });
      field.onChangeText(value, correcting && normalizeOtpDigits(value).length === digits.length);
    }

    useEffect(() => {
      const node = container.current!;
      setWidth(node.clientWidth);
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
      observer.observe(node);
      return () => observer.disconnect();
    }, []);

    const g = useMemo(() => resolveGeometry(boxCount, theme, width), [boxCount, theme, width]);
    const animateLayout = dynamicLength && !reducedMotion;
    const slots = useOtpSlots(g, animateLayout && status === 'idle');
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
        <div dir="ltr" style={{
          position: 'relative', width: g.width, height: g.height,
          transition: animateLayout ? `height ${RESIZE_MS}ms ease-out` : undefined,
        }}>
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
            {slots.map(({ geometry: layout, onExit }, index) => {
              const { x, y, scale, opacity } = boxTransform(layout, index, morph, orbit, shake, result);
              const origin = dynamicLength ? rowOrigin(layout, index) : { x: 0, y: 0 };
              const digit = digits[index];
              const active = field.focused && inputEditable && activeSlot(index, selection, digits.length, boxCount);
              const { borderColor, boxShadow } = boxColors(theme, status, active);
              return (
                <Box key={index} animate={animateLayout} onExit={onExit} style={{
                  position: 'absolute', display: 'grid', placeItems: 'center',
                  left: dynamicLength ? `calc(50% + ${origin.x - layout.width / 2}px)` : 0,
                  top: dynamicLength ? `calc(50% + ${origin.y - layout.height / 2}px)` : 0,
                  width: layout.boxSize, height: layout.boxSize, boxSizing: 'border-box',
                  transition: animateLayout ? resize : undefined, opacity,
                  transform: `translate(${x - origin.x}px, ${y - origin.y}px) scale(${scale})`,
                  border: `${theme.borderWidth}px solid ${borderColor}`,
                  borderRadius: theme.borderRadius * layout.fit, boxShadow,
                  backgroundColor: theme.fillColor,
                  backgroundImage: status === 'verifying'
                    ? `radial-gradient(circle ${side * 1.1}px at 100% 0%, ${corner}, ${theme.fillColor} 70%)`
                    : undefined,
                  color: theme.textColor, fontSize: digitSize(layout), fontWeight: 600, lineHeight: 1,
                }}>
                  {digit ? (
                    <span key={digit} ref={reducedMotion ? undefined : pop}>{digit}</span>
                  ) : active && (
                    <span key={reducedMotion ? 'still' : 'blink'} ref={reducedMotion ? undefined : blink} style={{
                      height: side * 0.4, width: 2, borderRadius: 1, backgroundColor: theme.textColor,
                    }} />
                  )}
                </Box>
              );
            })}
            {(status === 'warning' || status === 'connection-error') && (
              <OutcomeIcon kind={status} radius={inner * 0.7} time={result} morph={morph}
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
            ref={inputRef}
            type="text"
            inputMode="numeric"
            enterKeyHint={dynamicLength ? 'done' : undefined}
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
              if ((!correcting && !dynamicLength && g.columns === boxCount) || !inputEditable || event.detail !== 1 || event.shiftKey) return;
              const input = event.currentTarget;
              if ((dynamicLength || correcting) && input.selectionStart !== input.selectionEnd) return;
              const rect = input.getBoundingClientRect();
              const dx = ((event.clientX - rect.left) / rect.width - 0.5) * rowWidth(g);
              const index = slotAt(g, dx, event.clientY - rect.top - rect.height / 2);
              const range = slotSelection(index, digits.length, correcting);
              input.setSelectionRange(range.start, range.end);
              setSelection(range);
            }}
            onKeyDown={(event) => {
              if ((!field.autoVerify || correcting) && event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (!event.repeat) void field.verify();
              }
            }}
            onSelect={({ currentTarget: input }) => setSelection({
              start: input.selectionStart ?? digits.length, end: input.selectionEnd ?? digits.length,
            })}
            onChange={(event) => {
              const input = event.currentTarget;
              const position = input.selectionStart ?? input.value.length;
              if (correcting && digits.length === boxCount && input.value.length === digits.length + 1 &&
                position < input.value.length && normalizeOtpDigits(input.value[position - 1] ?? '')) {
                applyEdit(input.value.slice(0, position) + input.value.slice(position + 1), position);
                return;
              }
              if (correcting || (dynamicLength && /\D/.test(input.value))) {
                applyEdit(input.value, position);
                return;
              }
              setSelection({ start: position, end: position });
              field.onChangeText(input.value);
            }}
            onPaste={(event) => {
              const code = normalizeOtpDigits(event.clipboardData.getData('text'));
              if (dynamicLength || correcting) {
                event.preventDefault();
                if (!inputEditable || !code) return;
                const { selectionStart, selectionEnd } = event.currentTarget;
                const start = selectionStart ?? digits.length;
                const end = selectionEnd ?? start;
                if (correcting) {
                  const edit = correctionEdit(digits, { start, end }, code, field.maxLength, dynamicLength);
                  applyEdit(edit.value, edit.position);
                } else {
                  applyEdit(digits.slice(0, start) + code + digits.slice(end), start + code.length);
                }
              } else if (code.length >= boxCount) {
                event.preventDefault();
                field.onChangeText(code);
              }
            }}
            style={{
              position: 'absolute', top: dynamicLength ? `calc(50% - ${rowHeight(g) / 2}px)` : (g.height - rowHeight(g)) / 2,
              left: (g.width - rowWidth(g)) / 2,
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
