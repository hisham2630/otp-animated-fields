import React, {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  boxTransform,
  clamp01,
  digitSize,
  easeOutBack,
  innerRingRadius,
  outerRingRadius,
  resolveGeometry,
  ringFade,
  rowOrigin,
  slotAt,
  type OtpGeometry,
} from './geometry';
import { resolveTheme, type OtpTheme, type ResolvedOtpTheme } from './theme';
import { NativeOutcomeIcon } from './NativeOutcomeIcon';
import { useOtpAnimatedField } from './useOtpAnimatedField';
import { EXIT_MS, RESIZE_MS, useOtpSlots } from './useOtpSlots';
import { normalizeOtpDigits, type OtpAnimatedFieldRef, type OtpStatus, type OtpFieldProps } from './useOtpController';
import { activeSlot, correctionEdit, slotSelection } from './otpEditing';
import { alphaBlend, boxColors, withAlpha } from './colors';

export type { OtpAnimatedFieldRef, OtpStatus, OtpTheme };

export type OtpAnimatedFieldProps = OtpFieldProps & {
  style?: StyleProp<ViewStyle>;
};

type BoxFillStyle = ViewStyle & { experimental_backgroundImage?: string };

/** Flutter box fill: solid, or a top-right radial wash while orbiting. */
function boxFill(
  theme: OtpTheme,
  side: number,
  radius: number,
  borderColor: string,
  orbiting: boolean,
): BoxFillStyle {
  const fill: BoxFillStyle = {
    borderRadius: radius,
    borderWidth: theme.borderWidth,
    borderColor,
    backgroundColor: theme.fillColor,
  };
  if (!orbiting) return fill;
  const corner = alphaBlend(theme.accentColor, theme.fillColor, 0.8);
  const reach = side * 1.1;
  fill.experimental_backgroundImage =
    `radial-gradient(circle ${reach}px at 100% 0%, ${corner} 0%, ${theme.fillColor} 70%, ${theme.fillColor} 100%)`;
  return fill;
}

type BoxProps = {
  index: number;
  digit: string;
  geometry: OtpGeometry;
  theme: ResolvedOtpTheme;
  status: OtpStatus;
  focusedSlot: boolean;
  dynamicLength: boolean;
  onExit?: () => void;
  reducedMotion: boolean;
  morph: SharedValue<number>;
  orbit: SharedValue<number>;
  shake: SharedValue<number>;
  result: SharedValue<number>;
};

const resize = { duration: RESIZE_MS };

function OtpBox({
  index,
  digit,
  geometry,
  theme,
  status,
  focusedSlot,
  dynamicLength,
  onExit,
  reducedMotion,
  morph,
  orbit,
  shake,
  result,
}: BoxProps) {
  const showCursor = focusedSlot && !digit && status === 'idle';
  const cursor = useSharedValue(1);
  const pop = useSharedValue(digit ? 1 : 0.6);
  const animateLayout = dynamicLength && !reducedMotion;
  const presence = useSharedValue(animateLayout ? 0 : 1);

  useEffect(() => {
    if (!onExit) {
      presence.value = animateLayout ? withTiming(1, resize) : 1;
      return;
    }
    presence.value = withTiming(0, { duration: EXIT_MS }, finished => {
      if (finished) runOnJS(onExit)();
    });
    return () => cancelAnimation(presence);
  }, [animateLayout, onExit, presence]);

  useEffect(() => {
    if (!showCursor) {
      cancelAnimation(cursor);
      cursor.value = 0;
      return;
    }
    cursor.value = 1;
    if (reducedMotion) return;
    cursor.value = withRepeat(withTiming(0, { duration: 520 }), -1, true);
    return () => cancelAnimation(cursor);
  }, [cursor, showCursor, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) {
      pop.value = 1;
      return;
    }
    if (!digit) {
      pop.value = 0.6;
      return;
    }
    pop.value = 0.6;
    pop.value = withTiming(1, { duration: 180 });
    return () => cancelAnimation(pop);
  }, [digit, pop, reducedMotion]);

  const cursorStyle = useAnimatedStyle(() => ({ opacity: cursor.value }));
  const digitStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }],
  }));

  const origin = dynamicLength ? rowOrigin(geometry, index) : { x: 0, y: 0 };
  // Retarget the actual bounds during rapid wraps. A layout transition can be
  // interrupted between rows and leave the visual box away from its tap target.
  const bounds = useAnimatedStyle(() => ({
    left: animateLayout ? withTiming(origin.x, resize) : origin.x,
    top: animateLayout ? withTiming(origin.y, resize) : origin.y,
    width: animateLayout ? withTiming(geometry.boxSize, resize) : geometry.boxSize,
    height: animateLayout ? withTiming(geometry.boxSize, resize) : geometry.boxSize,
  }));
  const animatedStyle = useAnimatedStyle(() => {
    const { x, y, scale, opacity } = boxTransform(
      geometry, index, morph.value, orbit.value, shake.value, result.value,
    );
    return {
      opacity: opacity * presence.value,
      transform: [
        { translateX: x - origin.x }, { translateY: y - origin.y },
        { scale: scale * (0.6 + 0.4 * presence.value) },
      ],
    };
  }, [geometry, index, origin.x, origin.y]);

  const radius = theme.borderRadius * (geometry.fit || 1);
  const { borderColor, boxShadow } = boxColors(theme, status, focusedSlot);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.box,
        bounds,
        { boxShadow },
        animatedStyle,
      ]}
    >
      <View
        style={[
          styles.boxClip,
          boxFill(theme, geometry.boxSize, radius, borderColor, status === 'verifying'),
        ]}
      >
        {digit ? (
          <Animated.Text
            style={[
              styles.digit,
              digitStyle,
              {
                color: theme.textColor,
                fontSize: digitSize(geometry),
                lineHeight: digitSize(geometry),
              },
            ]}
          >
            {digit}
          </Animated.Text>
        ) : null}
        {showCursor ? (
          <Animated.View
            style={[
              styles.cursor,
              cursorStyle,
              {
                height: geometry.boxSize * 0.4,
                backgroundColor: theme.textColor,
              },
            ]}
          />
        ) : null}
      </View>
    </Animated.View>
  );
}

type RingsProps = {
  geometry: OtpGeometry;
  theme: ResolvedOtpTheme;
  morph: SharedValue<number>;
  orbit: SharedValue<number>;
  result: SharedValue<number>;
};

function OrbitDot({
  angle,
  outer,
  cx,
  cy,
  accent,
  morph,
  orbit,
  result,
}: {
  angle: number;
  outer: number;
  cx: number;
  cy: number;
  accent: string;
  morph: SharedValue<number>;
  orbit: SharedValue<number>;
  result: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const { rings, scale } = ringFade(morph.value, result.value);
    const sweep = -orbit.value * Math.PI * 2;
    let rel = (angle - sweep) % (Math.PI * 2);
    if (rel < 0) rel += Math.PI * 2;
    const r = outer * scale;
    return {
      opacity: rings * (0.1 + 0.9 * (rel / (Math.PI * 2))),
      transform: [
        { translateX: Math.cos(angle) * r },
        { translateY: Math.sin(angle) * r },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.dot,
        style,
        { left: cx - 0.9, top: cy - 0.9, backgroundColor: accent },
      ]}
    />
  );
}

function OrbitRings({ geometry, theme, morph, orbit, result }: RingsProps) {
  const c = { x: geometry.width / 2, y: geometry.height / 2 };
  const inner = innerRingRadius(geometry);
  const outer = outerRingRadius(geometry);
  const dotCount = Math.max(12, Math.round((2 * Math.PI * outer) / 7));
  const dots = Array.from({ length: dotCount }, (_, i) => (i / dotCount) * Math.PI * 2);

  const innerStyle = useAnimatedStyle(() => {
    const { rings, scale } = ringFade(morph.value, result.value);
    return {
      opacity: rings,
      transform: [{ scale: Math.max(0.01, scale) }],
    };
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        style={[
          styles.ring,
          innerStyle,
          {
            width: inner * 2,
            height: inner * 2,
            borderRadius: inner,
            borderColor: theme.ringColor,
            left: c.x - inner,
            top: c.y - inner,
          },
        ]}
      />
      {dots.map((angle) => (
        <OrbitDot
          key={angle}
          angle={angle}
          outer={outer}
          cx={c.x}
          cy={c.y}
          accent={theme.accentColor}
          morph={morph}
          orbit={orbit}
          result={result}
        />
      ))}
    </View>
  );
}

type CheckProps = {
  geometry: OtpGeometry;
  theme: ResolvedOtpTheme;
  result: SharedValue<number>;
};

function CheckLeg({
  x1,
  y1,
  x2,
  y2,
  stroke,
  color,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: number;
  color: string;
}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <View
      style={{
        position: 'absolute',
        width: len,
        height: stroke,
        left: (x1 + x2) / 2 - len / 2,
        top: (y1 + y2) / 2 - stroke / 2,
        borderRadius: stroke / 2,
        backgroundColor: color,
        transform: [{ rotate: `${deg}deg` }],
      }}
    />
  );
}

function SuccessCheck({ geometry, theme, result }: CheckProps) {
  const inner = innerRingRadius(geometry);
  const radius = inner * 0.7;
  const size = radius * 2;
  const c = { x: geometry.width / 2, y: geometry.height / 2 };

  const style = useAnimatedStyle(() => {
    const t = result.value;
    const pop = easeOutBack(clamp01((t - 0.3) / 0.45));
    return {
      opacity: t > 0.05 ? 1 : 0,
      transform: [{ scale: Math.max(0.01, pop) }],
    };
  });

  const draw = useAnimatedStyle(() => ({
    opacity: clamp01((result.value - 0.55) / 0.45),
  }));

  const r = radius;
  const stroke = Math.max(2, r * 0.13);
  const knee = { x: r * 0.88, y: r * 1.32 };

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.checkWrap,
        {
          width: size,
          height: size,
          left: c.x - radius,
          top: c.y - radius,
          borderRadius: radius,
          borderWidth: 2,
          borderColor: theme.successColor,
          backgroundColor: withAlpha(theme.successColor, 0.16),
        },
        style,
      ]}
    >
      <Animated.View style={[styles.checkMark, draw]}>
        <CheckLeg
          x1={r * 0.58}
          y1={r * 1.02}
          x2={knee.x}
          y2={knee.y}
          stroke={stroke}
          color={theme.successColor}
        />
        <CheckLeg
          x1={knee.x}
          y1={knee.y}
          x2={r * 1.45}
          y2={r * 0.7}
          stroke={stroke}
          color={theme.successColor}
        />
      </Animated.View>
    </Animated.View>
  );
}

function OtpAnimatedFieldInner(
  props: OtpAnimatedFieldProps,
  ref: Ref<OtpAnimatedFieldRef>,
) {
  const {
    dynamicLength = false,
    autoFocus = false,
    enabled = true,
    theme: themePartial,
    testID,
    style,
  } = props;

  const theme = useMemo(() => resolveTheme(themePartial), [themePartial]);

  const [maxWidth, setMaxWidth] = useState(360);
  const [reducedMotion, setReducedMotion] = useState(false);
  const input = useRef<TextInput>(null);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (alive) setReducedMotion(v);
    });
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReducedMotion,
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  const field = useOtpAnimatedField({ ...props, enabled, theme, reducedMotion, ref });
  const { recovery, inputEditable, digits, selection, setSelection } = field;
  const correcting = !!recovery;

  useLayoutEffect(() => {
    if (!recovery || !inputEditable) return;
    input.current?.focus();
  }, [recovery, inputEditable]);

  useEffect(() => {
    if (field.announcement) AccessibilityInfo.announceForAccessibility(field.announcement);
  }, [field.announcement]);

  const geometry = useMemo(() => {
    const g = resolveGeometry(field.boxCount, theme, maxWidth);
    // Anchor the coordinate system to the available width as slots move around its center.
    return dynamicLength ? { ...g, width: maxWidth } : g;
  }, [dynamicLength, field.boxCount, maxWidth, theme]);
  const slots = useOtpSlots(geometry, dynamicLength && !reducedMotion && field.status === 'idle');
  const size = useAnimatedStyle(() => ({
    height: dynamicLength && !reducedMotion ? withTiming(geometry.height, resize) : geometry.height,
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - maxWidth) > 0.5) setMaxWidth(w);
  };

  function onCorrection(text: string) {
    // TextInput reports the entire edited value, including the old text around a paste.
    const { start, end } = selection;
    const suffix = digits.slice(end);
    const limit = text.length - suffix.length;
    if (limit > start && text.startsWith(digits.slice(0, start)) && text.endsWith(suffix)) {
      const inserted = normalizeOtpDigits(text.slice(start, limit));
      const edit = correctionEdit(digits, selection, inserted, field.maxLength, dynamicLength);
      setSelection({ start: edit.position, end: edit.position });
      field.onChangeText(edit.value, inserted.length === 1 && edit.value.length === digits.length);
    } else {
      // Deletion, cut, or an autofill provider replacing the entire value.
      field.onChangeText(text);
    }
  }

  return (
    <View
      testID={testID}
      style={[styles.root, !dynamicLength && { minHeight: geometry.height }, style]}
      onLayout={onLayout}
    >
      <Animated.View
        style={[size, {
          width: geometry.width,
          direction: 'ltr',
          overflow: 'visible',
        }]}
      >
        {(!dynamicLength || field.status !== 'idle') && (
          <OrbitRings
            geometry={geometry}
            theme={theme}
            morph={field.morph}
            orbit={field.orbit}
            result={field.result}
          />
        )}
        {slots.map(({ geometry: layout, onExit }, i) => (
          <OtpBox
            key={i}
            index={i}
            digit={field.digits[i] ?? ''}
            geometry={layout}
            onExit={onExit}
            theme={theme}
            status={field.status}
            focusedSlot={field.focused && inputEditable && (dynamicLength || correcting
              ? activeSlot(i, selection, digits.length, field.boxCount) : i === digits.length)}
            dynamicLength={dynamicLength}
            reducedMotion={reducedMotion}
            morph={field.morph}
            orbit={field.orbit}
            shake={field.shake}
            result={field.result}
          />
        ))}
        {field.status === 'warning' || field.status === 'connection-error' ? (
          <NativeOutcomeIcon
            kind={field.status}
            geometry={geometry}
            result={field.result}
            morph={field.morph}
            color={field.status === 'warning' ? theme.warningColor : theme.connectionErrorColor}
          />
        ) : field.status === 'success' ? (
          <SuccessCheck geometry={geometry} theme={theme} result={field.result} />
        ) : null}
        <TextInput
          ref={input}
          value={field.digits}
          onChangeText={correcting ? onCorrection : field.onChangeText}
          selection={correcting ? selection : undefined}
          onSelectionChange={dynamicLength || correcting ? e => setSelection(e.nativeEvent.selection) : undefined}
          onPress={dynamicLength || correcting ? e => {
            if (!inputEditable) return;
            const { locationX, locationY } = e.nativeEvent;
            const slot = slotAt(geometry, locationX - geometry.width / 2, locationY - geometry.height / 2);
            const range = slotSelection(slot, digits.length, correcting);
            setSelection(range);
            input.current?.setSelection(range.start, range.end);
          } : undefined}
          returnKeyType={dynamicLength || correcting ? 'done' : undefined}
          onSubmitEditing={dynamicLength || correcting ? field.verify : undefined}
          onFocus={() => field.setFocused(true)}
          onBlur={() => field.setFocused(false)}
          editable={field.inputEditable}
          autoFocus={autoFocus}
          caretHidden
          contextMenuHidden={false}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          importantForAutofill="yes"
          style={dynamicLength || correcting ? [styles.hiddenInput, styles.pin] : styles.hiddenInput}
          accessibilityLabel={dynamicLength ? 'PIN' : 'One-time code'}
          accessibilityState={{ busy: field.status === 'verifying', disabled: !enabled }}
          accessibilityHint={field.announcement || undefined}
        />
      </Animated.View>
    </View>
  );
}

export const OtpAnimatedField = forwardRef(OtpAnimatedFieldInner);

const styles = StyleSheet.create({
  root: {
    width: '100%',
    alignItems: 'center',
    direction: 'ltr',
  },
  box: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  boxClip: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  digit: {
    fontWeight: '600',
    textAlign: 'center',
  },
  cursor: {
    position: 'absolute',
    width: 2,
    borderRadius: 1,
  },
  ring: {
    position: 'absolute',
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  dot: {
    position: 'absolute',
    width: 1.8,
    height: 1.8,
    borderRadius: 0.9,
  },
  checkWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: {
    ...StyleSheet.absoluteFill,
    opacity: 0.02,
    color: 'transparent',
    fontSize: 1,
  },
  pin: {
    writingDirection: 'ltr',
    textAlign: 'left',
  },
});
