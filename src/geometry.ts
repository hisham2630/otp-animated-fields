/** Point in the field's coordinate space. */
export type Point = { x: number; y: number };

/** Resolved sizes and positions for one layout pass. */
export type OtpGeometry = {
  length: number;
  columns: number;
  fit: number;
  boxSize: number;
  gap: number;
  orbitBoxScale: number;
  orbitRadius: number;
  width: number;
  height: number;
};

const EXTENT_FACTOR = 0.75;

export type GeometryTheme = {
  boxSize: number;
  gap: number;
  orbitBoxScale: number;
  orbitRadius?: number;
};

/** Keep short codes on one row. Balance longer codes over two rows on narrow screens. */
export function resolveGeometry(
  length: number,
  theme: GeometryTheme,
  maxWidth: number,
): OtpGeometry {
  if (!Number.isSafeInteger(length) || length <= 0) {
    throw new Error('length must be a positive integer');
  }

  const bounded = Number.isFinite(maxWidth) && maxWidth > 0;
  const naturalWidth = (count: number) => count * theme.boxSize + (count - 1) * theme.gap;
  // Below this scale a 24px digit would be smaller than 13px.
  const wrap = length > 8 && bounded && maxWidth / naturalWidth(length) < 13 / 24;
  const columns = wrap ? Math.ceil(length / 2) : length;
  const fit = bounded ? Math.min(1, maxWidth / naturalWidth(columns)) : 1;
  const boxSize = theme.boxSize * fit;
  const gap = theme.gap * fit;
  const orbitBoxSize = boxSize * theme.orbitBoxScale;

  // Keep neighbours on the orbit 1.5 boxes apart, center to center.
  const spacingRadius =
    length >= 3 ? (orbitBoxSize * 1.5) / (2 * Math.sin(Math.PI / length)) : 0;
  let orbitRadius = theme.orbitRadius ?? Math.max(boxSize * 0.83, spacingRadius);
  if (bounded) {
    const widestRadius = maxWidth / 2 - orbitBoxSize * EXTENT_FACTOR;
    orbitRadius = Math.max(0, Math.min(orbitRadius, widestRadius));
  }

  const orbitExtent = 2 * (orbitRadius + orbitBoxSize * EXTENT_FACTOR);
  const rowWidth = columns * boxSize + (columns - 1) * gap;

  return {
    length,
    columns,
    fit,
    boxSize,
    gap,
    orbitBoxScale: theme.orbitBoxScale,
    orbitRadius,
    width: Math.max(rowWidth, orbitExtent),
    height: Math.max(wrap ? 2 * boxSize + gap : boxSize, orbitExtent),
  };
}

export function rowWidth(g: OtpGeometry): number {
  'worklet';
  return g.columns * g.boxSize + (g.columns - 1) * g.gap;
}

export function rowHeight(g: OtpGeometry): number {
  'worklet';
  return g.columns === g.length ? g.boxSize : 2 * g.boxSize + g.gap;
}

export function digitSize(g: OtpGeometry): number {
  const normal = 24 * g.fit;
  return g.columns === g.length ? normal : Math.max(normal, Math.min(14, g.boxSize * 0.55));
}

export function orbitBoxSize(g: OtpGeometry): number {
  return g.boxSize * g.orbitBoxScale;
}

export function innerRingRadius(g: OtpGeometry): number {
  return g.orbitRadius + orbitBoxSize(g) * 0.19;
}

export function outerRingRadius(g: OtpGeometry): number {
  return g.orbitRadius + orbitBoxSize(g) * 0.62;
}

export function center(g: OtpGeometry): Point {
  'worklet';
  return { x: g.width / 2, y: g.height / 2 };
}

/** Center each row independently, including the shorter row of an odd-length code. */
export function rowCenter(g: OtpGeometry, index: number): Point {
  'worklet';
  const row = Math.floor(index / g.columns);
  const count = row === 0 ? g.columns : g.length - g.columns;
  const pitch = g.boxSize + g.gap;
  return {
    x: g.width / 2 + (index % g.columns - (count - 1) / 2) * pitch,
    y: (g.height - rowHeight(g)) / 2 + row * pitch + g.boxSize / 2,
  };
}

/** Position in the row before the independent orbit and shake transforms. */
export function rowOrigin(g: OtpGeometry, index: number): Point {
  'worklet';
  const p = rowCenter(g, index);
  return { x: p.x - g.boxSize / 2, y: p.y - g.boxSize / 2 };
}

/** Map a press relative to the field center to the nearest slot in its row. */
export function slotAt(g: OtpGeometry, dx: number, dy: number): number {
  const start = g.columns < g.length && dy >= 0 ? g.columns : 0;
  const count = start ? g.length - start : g.columns;
  const column = Math.floor(count / 2 + dx / (g.boxSize + g.gap));
  return start + Math.max(0, Math.min(count - 1, column));
}

/**
 * Base angle on the orbit before rotation.
 * First and last boxes wrap over the top so digits read clockwise.
 */
export function baseAngle(g: OtpGeometry, index: number): number {
  'worklet';
  const step = (2 * Math.PI) / g.length;
  return -Math.PI / 2 + (index - (g.length - 1) / 2) * step;
}

/** Center of box `index` after `turns` revolutions. */
export function orbitCenter(
  g: OtpGeometry,
  index: number,
  turns: number,
  radiusFactor = 1,
): Point {
  'worklet';
  const angle = baseAngle(g, index) + turns * 2 * Math.PI;
  const r = g.orbitRadius * radiusFactor;
  const c = center(g);
  return { x: c.x + Math.cos(angle) * r, y: c.y + Math.sin(angle) * r };
}

/** Cubic ease-in-out, matching Flutter Curves.easeInOutCubic. */
export function easeInOutCubic(t: number): number {
  'worklet';
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Cubic ease-in, matching Flutter Curves.easeInCubic. */
export function easeInCubic(t: number): number {
  'worklet';
  return t * t * t;
}

export function clamp01(v: number): number {
  'worklet';
  return Math.min(1, Math.max(0, v));
}

/**
 * Staggered morph progress for box `index` (0 = row, 1 = orbit).
 * Port of OtpMotion.travel.
 */
export function travel(morph: number, index: number, length: number): number {
  'worklet';
  const delay = length > 1 ? Math.min(0.08, 0.3 / (length - 1)) : 0;
  const window = 1 - delay * (length - 1);
  const local = (morph - delay * index) / window;
  return easeInOutCubic(clamp01(local));
}

/** Orbit collapse 0→1 over the first 45% of the result animation. */
export function convergence(result: number): number {
  'worklet';
  return easeInCubic(clamp01(result / 0.45));
}

/**
 * Horizontal shake offset as a fraction of amplitude.
 * Shake occupies the first 60% of the error animation; then a pause.
 */
export function shakeOffset(shake: number): number {
  'worklet';
  const t = clamp01(shake / 0.6);
  const swings = 3;
  return Math.sin(t * swings * 2 * Math.PI) * (1 - t);
}

export function easeOutBack(t: number): number {
  'worklet';
  const c = 1.70158;
  const x = t - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
}

export function ringFade(morph: number, result: number): { rings: number; scale: number } {
  'worklet';
  const appear = clamp01((morph - 0.35) / 0.65);
  const eased = 1 - Math.pow(1 - appear, 3);
  const outT = clamp01(result / 0.45);
  const out = outT * outT * outT;
  return {
    rings: eased * (1 - out),
    scale: (0.6 + 0.4 * eased) * (1 - 0.45 * out),
  };
}

export function boxTransform(
  geometry: OtpGeometry, index: number, morph: number, orbit: number, shake: number, result: number,
) {
  'worklet';
  const t = travel(morph, index, geometry.length);
  const conv = convergence(result);
  // After a complete icon, reverse travel from the center directly to each slot.
  const collapsed = conv * t;
  const shakeX = shakeOffset(shake) * geometry.boxSize * 0.16;
  const onOrbit = orbitCenter(geometry, index, orbit, 1 - conv);
  const inRow = rowCenter(geometry, index);
  const half = geometry.boxSize / 2;
  return {
    x: inRow.x + shakeX + (onOrbit.x - inRow.x) * t - half,
    y: inRow.y + (onOrbit.y - inRow.y) * t - half,
    scale: (1 + (geometry.orbitBoxScale - 1) * t) * (1 - 0.7 * collapsed),
    opacity: 1 - collapsed,
  };
}
