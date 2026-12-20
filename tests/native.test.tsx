import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import React, { act, createRef } from 'react';
import { createRoot } from 'test-renderer';
import { OtpAnimatedField, type OtpAnimatedFieldProps, type OtpAnimatedFieldRef, type OtpVerifyResult } from '../src';
import { resolveGeometry, rowCenter } from '../src/geometry';
import { otpThemeLight } from '../src/theme';
import { host } from './nativeHost';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const all = ['error', 'warning', 'connection-error'] as const;

async function mount(t: TestContext, outcome: OtpVerifyResult, options: Partial<OtpAnimatedFieldProps> = {}, reduced = false) {
  host.reduced = reduced;
  host.focusCount = 0;
  host.animations = [];
  const ref = createRef<OtpAnimatedFieldRef>();
  const root = createRoot({ isStrictMode: true, textComponentTypes: ['Text'] });
  const events: string[] = [];
  const changes: string[] = [];
  const requests: string[] = [];
  const input = () => root.container.queryAll(node => node.type === 'TextInput')[0].props;
  const change = (text: string) => act(async () => { input().onChangeText(text); });
  const select = (start: number, end: number) => act(async () => {
    input().onSelectionChange({ nativeEvent: { selection: { start, end } } });
  });
  const tap = (index: number, count: number) => act(async () => {
    const layout = resolveGeometry(count, otpThemeLight, 360);
    const point = rowCenter(options.dynamicLength ? { ...layout, width: 360 } : layout, index);
    input().onPress({ nativeEvent: { locationX: point.x, locationY: point.y } });
  });
  await act(async () => {
    root.render(<OtpAnimatedField ref={ref} length={4} autoVerify={false}
      theme={{ minVerifyingMs: 0, morphDurationMs: 80, errorDurationMs: 90, warningDurationMs: 110, connectionErrorDurationMs: 120 }}
      onVerify={async code => { requests.push(code); return outcome; }}
      onCodeChange={code => changes.push(code)} onStatusChanged={status => events.push(status)}
      onFailed={() => events.push('failed')} onWarning={() => events.push('warned')}
      onConnectionError={() => events.push('disconnected')} onVerified={() => events.push('verified')}
      {...options} />);
  });
  t.after(async () => { await act(async () => root.unmount()); });
  const submit = () => act(async () => {
    await Promise.all([ref.current!.verify(), ref.current!.verify()]);
  });
  const reset = () => act(async () => { ref.current!.reset(); });
  return { input, events, changes, requests, change, select, tap, submit, reset };
}

for (const [result, callback, animations] of [
  [false, 'failed', [80, 80, 90]], ['warning', 'warned', [80, 110, 80]],
  ['connection-error', 'disconnected', [80, 120, 80]],
] as const) {
  test(`native ${result} restores after the entire animation and supports correction`, async t => {
    const field = await mount(t, result, { preserveCodeOn: all });
    await field.change('٠۰1۲');
    await field.submit();
    assert.deepEqual(host.animations, animations);
    assert.equal(host.focusCount, 1);
    assert.deepEqual(field.input().selection, { start: 4, end: 4 });
    assert.equal(field.input().editable, true);
    assert.deepEqual(field.events, ['verifying', result || 'error', 'idle', callback]);
    assert.deepEqual(field.changes, ['0012']);
    await field.tap(1, 4);
    assert.deepEqual(host.selection, [1, 2]);
    await field.change('0۷12');
    assert.equal(field.input().value, '0712');
    await field.select(2, 2);
    await field.change('07٨12');
    assert.equal(field.input().value, '0782');
    await field.select(1, 3);
    await field.change('02');
    assert.equal(field.input().value, '02');
    await field.select(1, 1);
    await field.change('0٠-۹۸ ٧2');
    assert.equal(field.input().value, '0987');
    assert.deepEqual(field.requests, ['0012']);
    await field.reset();
    assert.equal(field.input().value, '');
    assert.equal(field.input().selection, undefined);
  });
}

test('native dynamic recovery restores 1–16 digits, wrapped tap targets and complete pastes', async t => {
  const field = await mount(t, 'connection-error', { dynamicLength: true, preserveCodeOn: all }, true);
  for (let n = 1; n <= 16; n++) {
    const code = '0123456789012345'.slice(0, n);
    await field.change(code);
    await field.submit();
    assert.equal(field.input().value, code);
    assert.equal(field.input().editable, true);
    assert.equal(field.requests.length, n);
    await field.tap(n - 1, Math.min(n + 1, 16));
    assert.deepEqual(host.selection, [n - 1, n]);
    await field.change(code.slice(0, -1) + '۶');
    assert.equal(field.input().value, code.slice(0, -1) + '6');
    await field.select(n, n);
    await field.change(field.input().value + '٠۱۲-٣');
    assert.equal(field.input().value, '0123');
    await field.reset();
  }
  assert.equal(host.focusCount, 16);
  assert.deepEqual(host.animations, []);
  assert.equal(field.events.filter(event => event === 'disconnected').length, 16);
});

test('native fixed auto-verification ignores unchanged input and a delete/retype, accepts a correction once', async t => {
  const field = await mount(t, 'error', { length: 1, autoVerify: true, preserveCodeOn: ['error'] }, true);
  await field.change('٠');
  await field.submit();
  await field.change('0');
  await field.change('');
  await field.select(0, 0);
  await field.change('۰');
  await act(async () => { await delay(350); });
  assert.deepEqual(field.requests, ['0']);
  await field.tap(0, 1);
  await field.change('۵');
  await act(async () => { await delay(350); });
  assert.deepEqual(field.requests, ['0', '5']);
  assert.equal(host.focusCount, 2);
  assert.equal(field.events.filter(e => e === 'failed').length, 2);
});

for (const result of ['success', 'error', 'warning', 'connection-error'] as const) {
  test(`native default ${result} behavior is unchanged`, async t => {
    const field = await mount(t, result, result === 'success' ? { preserveCodeOn: all } : {});
    await field.change('0123');
    await field.submit();
    assert.equal(field.input().editable, result === 'error');
    assert.equal(field.input().value, result === 'error' ? '' : '0123');
    assert.equal(host.focusCount, 0);
    assert.equal(field.requests.length, 1);
    await field.reset();
    assert.equal(field.input().value, '');
  });
}
