import { clamp01, easeOutBack, type Point } from './geometry';

export type IconKind = 'warning' | 'connection-error';

type Stroke = {
  points: Point[];
  width: number;
  start: number;
  end: number;
};

// Both renderers draw the same strokes in a 100 x 100 coordinate space.
function arc(x: number, y: number, radius: number, from: number, to: number): Point[] {
  const steps = Math.ceil(Math.abs(to - from) / 7);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (from + (to - from) * i / steps) * Math.PI / 180;
    return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) };
  });
}

function line(x: number, y: number, x2: number, y2: number, width: number, start: number, end: number): Stroke {
  return { points: [{ x, y }, { x: x2, y: y2 }], width, start, end };
}

const triangle = [
  ...arc(50, 22, 8, 210, 330),
  ...arc(83, 80, 8, -30, 90),
  ...arc(17, 80, 8, 90, 210),
];
triangle.push(triangle[0]);

// Leave room around the slash so it remains legible on any background.
function wifiArc(radius: number, start: number, leftEnd: number, rightStart?: number): Stroke[] {
  const stroke = { width: 7, start, end: start + 0.17 };
  const left = { ...stroke, points: arc(50, 84, radius, -134, leftEnd) };
  if (rightStart === undefined) return [left];
  return [left, { ...stroke, points: arc(50, 84, radius, rightStart, -46) }];
}

export const iconStrokes: Record<IconKind, Stroke[]> = {
  warning: [
    { points: triangle, width: 6.5, start: 0.32, end: 0.72 },
    line(50, 39, 50, 58, 7, 0.62, 0.76),
    line(50, 71, 50, 71.1, 8, 0.74, 0.8),
  ],
  'connection-error': [
    ...wifiArc(65, 0.33, -122, -104),
    ...wifiArc(47, 0.41, -117, -91),
    ...wifiArc(29, 0.49, -105),
    line(50, 84, 50, 84.1, 11, 0.56, 0.64),
    line(13, 13, 87, 87, 7, 0.62, 0.8),
  ],
};

export function strokeProgress(time: number, start: number, end: number) {
  'worklet';
  return clamp01((time - start) / (end - start));
}

export function iconFrame(kind: IconKind, time: number) {
  'worklet';
  const enter = strokeProgress(time, 0.3, 0.68);
  const pulses = kind === 'warning' ? 1 : 2;
  const beat = Math.sin(Math.PI * pulses * strokeProgress(time, 0.72, 1)) ** 2;
  return {
    scale: 0.65 + 0.35 * easeOutBack(enter) + 0.045 * beat,
    glow: enter * (0.55 + 0.45 * beat),
  };
}

// Native rounded line segments follow the same path-length timing as SVG.
export function strokeSegments({ points, width, start, end }: Stroke) {
  const parts = points.slice(1).map((point, index) => {
    const prev = points[index];
    const dx = point.x - prev.x;
    const dy = point.y - prev.y;
    return {
      x: (prev.x + point.x) / 2, y: (prev.y + point.y) / 2,
      angle: Math.atan2(dy, dx), length: Math.hypot(dx, dy), width,
    };
  });
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  let cursor = start;
  return parts.map((part) => {
    const from = cursor;
    cursor += (end - start) * part.length / total;
    return { ...part, start: from, end: cursor };
  });
}
