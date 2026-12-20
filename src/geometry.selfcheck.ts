import { iconFrame, iconStrokes, strokeProgress, strokeSegments } from './outcomeIcon';
import { resolveTheme, otpThemeLight, type OtpTheme } from './theme';
import {
  resolveGeometry,
  rowCenter,
  rowOrigin,
  slotAt,
  orbitCenter,
  travel,
  shakeOffset,
  convergence,
  boxTransform,
  type GeometryTheme,
} from './geometry';

const theme: GeometryTheme = {
  boxSize: 56,
  gap: 10,
  orbitBoxScale: 0.64,
};

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

const g = resolveGeometry(6, theme, 360);
assert(g.fit <= 1, 'fit should be <= 1');
assert(g.boxSize > 0, 'boxSize positive');
assert(g.width >= g.boxSize, 'width covers a box');

const first = rowCenter(g, 0);
const last = rowCenter(g, 5);
assert(first.x < last.x, 'row centers left to right');
assert(Math.abs(first.y - last.y) < 1e-9, 'row centers share y');

const o0 = orbitCenter(g, 0, 0);
const o5 = orbitCenter(g, 5, 0);
const midX = g.width / 2;
const midY = g.height / 2;
// First/last are mirrors about the vertical axis (row wrapped onto the circle).
assert(Math.abs(o0.x + o5.x - 2 * midX) < 1e-6, 'ends symmetric in x');
assert(Math.abs(o0.y - o5.y) < 1e-6, 'ends share y');
assert(
  Math.abs(Math.hypot(o0.x - midX, o0.y - midY) - g.orbitRadius) < 1e-6,
  'first box on orbit',
);

assert(travel(0, 0, 6) === 0, 'travel at morph 0');
assert(travel(1, 5, 6) === 1, 'travel at morph 1');
assert(travel(0.2, 0, 6) > travel(0.2, 5, 6), 'earlier boxes leave first');

assert(Math.abs(shakeOffset(0)) < 1e-9, 'shake starts at 0');
assert(Math.abs(shakeOffset(1)) < 1e-9, 'shake ends at 0');
assert(convergence(0) === 0, 'convergence starts at 0');
assert(convergence(1) === 1, 'convergence ends at 1');

// Narrow width shrinks boxes.
const tight = resolveGeometry(6, theme, 200);
assert(tight.fit < 1, 'tight fit shrinks');
assert(tight.boxSize < theme.boxSize, 'boxSize shrunk');

for (const length of [9, 15, 16]) {
  const narrow = resolveGeometry(length, theme, 280);
  assert(narrow.columns === Math.ceil(length / 2), 'long codes wrap evenly');
  for (let i = 0; i < length; i++) {
    const { x, y } = rowCenter(narrow, i);
    const half = narrow.boxSize / 2;
    assert(x >= half - 1e-6 && x + half <= 280 + 1e-6, 'box fits horizontally');
    assert(y >= half && y + half <= narrow.height, 'box fits vertically');
    assert(travel(1, i, length) === 1, 'every digit reaches the orbit');
  }
}
assert(resolveGeometry(16, theme, 1200).columns === 16, 'wide layouts keep one row');

for (const width of [200, 300, 360, 482, 1200]) {
  for (let length = 1; length <= 16; length++) {
    const layout = resolveGeometry(length, theme, width);
    assert(layout.width <= width + 1e-6, 'PIN fits available width');
    for (let i = 0; i < length; i++) {
      const { x, y } = rowCenter(layout, i);
      const origin = rowOrigin(layout, i);
      assert(origin.x >= -1e-6 && origin.y >= -1e-6, 'slot starts inside the field');
      assert(origin.x + layout.boxSize <= layout.width + 1e-6, 'slot fits the field');
      assert(slotAt(layout, x - layout.width / 2, y - layout.height / 2) === i, 'tap targets its slot');
      const orbit = orbitCenter(layout, i, 0.25);
      assert(Math.abs(Math.hypot(orbit.x - layout.width / 2, orbit.y - layout.height / 2) -
        layout.orbitRadius) < 1e-6, 'submitted PIN digit stays on the orbit');
      const collapsed = boxTransform(layout, i, 1, 0.25, 0, 1);
      const returning = boxTransform(layout, i, 0.5, 0.25, 0, 1);
      const restored = boxTransform(layout, i, 0, 0.25, 0, 1);
      assert(collapsed.opacity === 0 && returning.opacity > 0 && returning.opacity < 1,
        'collapsed digits fade in during the return');
      assert(restored.x === origin.x && restored.y === origin.y && restored.opacity === 1 && restored.scale === 1,
        'the return ends at the original box before resetting motion');
    }
  }
}

// A fully specified pre-extension theme is still assignable.
const { warningColor, warningDurationMs, connectionErrorColor, connectionErrorDurationMs, ...old } = otpThemeLight;
const legacy: OtpTheme = old;
const defaults = resolveTheme(legacy);
assert(defaults.warningColor === warningColor && defaults.warningDurationMs === warningDurationMs,
  'legacy themes match the light warning defaults');
assert(defaults.connectionErrorColor === connectionErrorColor &&
  defaults.connectionErrorDurationMs === connectionErrorDurationMs, 'legacy themes match the light connection defaults');
assert(defaults.warningColor === '#F59E0B' && defaults.warningDurationMs === 1000, 'warning defaults');
assert(defaults.connectionErrorColor === '#64748B' && defaults.connectionErrorDurationMs === 1100, 'connection defaults');
assert(resolveTheme({ warningDurationMs: 0 }).warningDurationMs === 0, 'zero durations respected');

for (const kind of ['warning', 'connection-error'] as const) {
  for (const stroke of iconStrokes[kind]) {
    const parts = strokeSegments(stroke);
    assert(parts.length > 0, 'nonempty native path');
    assert(Math.abs(parts[parts.length - 1].end - stroke.end) < 1e-9, 'native and web finish together');
    for (const part of parts) {
      assert(part.length > 0 && part.start < part.end, 'positive stroke length and time');
      assert(strokeProgress(0, part.start, part.end) === 0, 'starts hidden');
      assert(strokeProgress(1, part.start, part.end) === 1, 'fully drawn at rest');
    }
  }
  assert(iconFrame(kind, 1).scale === 1, 'icon settles at natural size');
  const pulsesAtMidpoint = iconFrame(kind, 0.86).scale > 1.01;
  assert(pulsesAtMidpoint === (kind === 'warning'), 'single and double pulse differ');
}

console.log('geometry.selfcheck: ok');
