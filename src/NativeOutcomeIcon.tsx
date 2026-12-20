import React from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { withAlpha } from './colors';
import { innerRingRadius, type OtpGeometry } from './geometry';
import { iconFrame, iconStrokes, strokeProgress, strokeSegments, type IconKind } from './outcomeIcon';

const segments = {
  warning: iconStrokes.warning.flatMap(strokeSegments),
  'connection-error': iconStrokes['connection-error'].flatMap(strokeSegments),
};

function Segment({ segment, unit, color, result }: {
  segment: ReturnType<typeof strokeSegments>[number];
  unit: number;
  color: string;
  result: SharedValue<number>;
}) {
  const { x, y, angle, length, width, start, end } = segment;
  const w = (length + width) * unit;
  const h = width * unit;
  const draw = useAnimatedStyle(() => {
    const t = strokeProgress(result.value, start, end);
    // Grow from the first endpoint while keeping the line caps round.
    const drawn = (length * t + width) * unit;
    return {
      opacity: Math.min(1, t * 5),
      transform: [{ translateX: (drawn - w) / 2 }, { scaleX: drawn / w }],
    };
  });
  return (
    <View style={{
      position: 'absolute', left: x * unit - w / 2, top: y * unit - h / 2,
      transform: [{ rotate: `${angle}rad` }],
    }}>
      <Animated.View style={[{ width: w, height: h, borderRadius: h / 2, backgroundColor: color }, draw]} />
    </View>
  );
}

export function NativeOutcomeIcon({ geometry, color, kind, result, morph }: {
  geometry: OtpGeometry;
  color: string;
  kind: IconKind;
  result: SharedValue<number>;
  morph: SharedValue<number>;
}) {
  const radius = innerRingRadius(geometry) * 0.7;
  const scale = useAnimatedStyle(() => ({
    opacity: morph.value,
    transform: [{ scale: iconFrame(kind, result.value).scale * morph.value }],
  }));
  const glow = useAnimatedStyle(() => ({ opacity: iconFrame(kind, result.value).glow }));
  return (
    <Animated.View pointerEvents="none" style={[{
      position: 'absolute', width: radius * 2, height: radius * 2,
      left: geometry.width / 2 - radius, top: geometry.height / 2 - radius,
    }, scale]}>
      <Animated.View style={[{
        position: 'absolute', top: radius * 0.4, left: radius * 0.4,
        width: radius * 1.2, height: radius * 1.2, borderRadius: radius,
        backgroundColor: withAlpha(color, 0.26),
        boxShadow: `0px 0px ${radius * 0.6}px ${radius * 0.25}px ${withAlpha(color, 0.26)}`,
      }, glow]} />
      {segments[kind].map((segment, index) => (
        <Segment key={index} segment={segment} unit={radius / 50} color={color} result={result} />
      ))}
    </Animated.View>
  );
}
