import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { OtpAnimatedField } from 'otp-animated-fields/web';

let browser;
let bundle;

before(async () => {
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: 'jsx',
      contents: `
        import React, { createRef, StrictMode } from 'react';
        import { createRoot } from 'react-dom/client';
        import { OtpAnimatedField } from 'otp-animated-fields/web';
        const root = createRoot(document.querySelector('main'));
        const ref = createRef();
        window.events = [];
        window.changes = [];
        window.rejections = [];
        window.requests = [];
        window.unmount = () => root.unmount();
        window.reset = () => ref.current.reset();
        window.verify = () => ref.current.verify();
        window.render = (enabled = true, autoVerify = true, theme = {}, length = 4) => root.render(
          <StrictMode>
            <OtpAnimatedField ref={ref} length={length} autoFocus autoVerify={autoVerify} testID="otp" enabled={enabled}
              theme={{ morphDurationMs: 80, minVerifyingMs: 110, successDurationMs: 100, errorDurationMs: 100,
                warningDurationMs: 180, connectionErrorDurationMs: 200, ...theme }}
              onVerify={code => new Promise((resolve, reject) => requests.push({ code, resolve, reject }))}
              onStatusChanged={status => events.push(status)}
              onCodeChange={code => changes.push(code)}
              onInputRejected={reason => rejections.push(reason)}
              onVerified={code => events.push('ok ' + code)}
              onFailed={() => events.push('failed')}
              onWarning={() => events.push('warned')}
              onConnectionError={() => events.push('disconnected')} />
          </StrictMode>
        );
        render();
      `,
    },
    bundle: true,
    write: false,
  });
  bundle = result.outputFiles[0].text;
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
});

after(() => browser?.close());

async function mount(t, reducedMotion = 'no-preference') {
  const page = await browser.newPage({ reducedMotion });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(4000);
  await page.setContent('<main dir="rtl" style="width:200px"></main>');
  await page.addScriptTag({ content: bundle });
  const input = page.getByRole('textbox', { name: 'One-time code' });
  await input.waitFor();
  return { page, input };
}

test('server rendering does not require a browser or native runtime', () => {
  const html = renderToString(createElement(OtpAnimatedField, { onVerify: async () => true }));
  assert.match(html, /one-time-code/);
  assert.match(html, /data-status="idle"/);
});

test('Arabic-Indic keystrokes display and verify as Western digits', async t => {
  const { page, input } = await mount(t, 'reduce');
  await page.evaluate(() => render(true, true, {}, 6));
  await page.keyboard.type('١٢٣٤٥');
  assert.equal(await input.inputValue(), '12345');
  assert.equal(await page.evaluate(() => requests.length), 0);
  await page.keyboard.type('٦');
  await page.waitForFunction(() => requests.length === 1);
  assert.equal(await input.inputValue(), '123456');
  assert.equal(await page.locator('[aria-hidden="true"]').textContent(), '123456');
  assert.deepEqual(await page.evaluate(() => changes.slice(-6)),
    ['1', '12', '123', '1234', '12345', '123456']);
  assert.deepEqual(await page.evaluate(() => requests.map(r => r.code)), ['123456']);
  await page.evaluate(() => requests[0].resolve(true));
  await page.waitForFunction(() => events.includes('ok 123456'));
});

test('formatted mixed Arabic, Persian and Western paste replaces partial input and keeps zeros', async t => {
  const { page, input } = await mount(t);
  await page.evaluate(() => render(true, false, {}, 16));
  await input.fill('99');
  await input.evaluate(el => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '٠١٢٣ ٤٥٦٧-٨٩۰۱ ۲۳45');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  assert.equal(await input.inputValue(), '0123456789012345');
  assert.equal(await page.evaluate(() => requests.length), 0);
  await input.press('Enter');
  assert.deepEqual(await page.evaluate(() => requests.map(r => r.code)), ['0123456789012345']);
});

test('changing length cancels pending results and waits for the full 16 digits', async t => {
  const { page, input } = await mount(t, 'reduce');
  await page.evaluate(() => render(true, true, {}, 6));
  await input.fill('482916');
  await page.locator('[data-status=verifying]').waitFor();
  await page.evaluate(() => render(true, true, {}, 16));
  await page.locator('[data-status=idle]').waitFor();
  assert.equal(await input.inputValue(), '');
  await page.evaluate(() => requests[0].resolve('warning'));
  await input.fill('012345678901234');
  assert.equal(await page.evaluate(() => requests.length), 1);
  await input.press('5');
  await page.waitForFunction(() => requests.length === 2);
  await page.evaluate(() => requests[1].resolve(true));
  await page.waitForFunction(() => events.includes('ok 0123456789012345'));
  assert.deepEqual(await page.evaluate(() => requests.map(r => r.code)), ['482916', '0123456789012345']);
  assert.equal(await page.evaluate(() => events.includes('warned')), false);
  await page.evaluate(() => render(true, true, {}, 6));
  await page.locator('[data-status=idle]').waitFor();
  assert.equal(await input.inputValue(), '');
  assert.equal(await input.isEditable(), true);
});

test('manual 16-digit paste wraps into two editable rows on a narrow screen', async t => {
  const { page, input } = await mount(t);
  await page.evaluate(() => render(true, false, {}, 16));
  await input.evaluate(el => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '0123 4567 8901 2345');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  assert.equal(await input.inputValue(), '0123456789012345');
  const boxes = page.locator('[aria-hidden="true"] > div');
  assert.equal(await boxes.count(), 16);
  const first = await boxes.first().boundingBox();
  const ninth = await boxes.nth(8).boundingBox();
  assert.equal(ninth.x, first.x);
  assert.ok(ninth.y > first.y + first.height);
  await page.mouse.click(ninth.x + ninth.width / 2, ninth.y + ninth.height / 2);
  assert.equal(await input.evaluate(el => el.selectionStart), 8);
  assert.equal(await page.evaluate(() => requests.length), 0);
  await input.press('Enter');
  assert.equal(await page.evaluate(() => requests[0].code), '0123456789012345');
});

test('responsive input filters digits, orbits once per request and shows success', async t => {
  const { page, input } = await mount(t);
  await page.waitForFunction(() => document.querySelector('input').offsetWidth === 200);
  assert.equal(await input.evaluate(el => el === document.activeElement), true);
  await page.keyboard.type('0x12');
  await page.keyboard.press('Backspace');
  assert.equal(await input.inputValue(), '01');
  await page.keyboard.type('23');
  await page.waitForFunction(() => document.querySelector('[style*="dotted"]'));
  assert.equal(await input.isEditable(), false);
  await page.evaluate(() => { verify(); requests[0].resolve(true); });
  await page.waitForFunction(() => events.includes('ok 0123'));
  assert.deepEqual(await page.evaluate(() => requests.map(r => r.code)), ['0123']);
  assert.deepEqual(await page.evaluate(() => events), ['verifying', 'success', 'ok 0123']);
  await page.locator('svg').waitFor();
  await page.evaluate(() => reset());
  await page.locator('[data-status=idle]').waitFor();
  assert.equal(await input.inputValue(), '');
  assert.deepEqual(await page.evaluate(() => changes.slice(-2)), ['0123', '']);
});

test('incomplete verify preserves digits, formatted paste replaces them, failure clears', async t => {
  const { page, input } = await mount(t);
  await input.fill('12');
  await page.evaluate(() => verify());
  await page.waitForFunction(() => events.includes('idle'));
  assert.equal(await input.inputValue(), '12');
  await input.evaluate(el => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '03-45');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  await page.waitForFunction(() => requests.length === 1);
  assert.equal(await page.evaluate(() => requests[0].code), '0345');
  await page.evaluate(() => requests[0].reject(new Error('offline')));
  await page.waitForFunction(() => events.includes('failed'));
  assert.equal(await input.inputValue(), '');
  assert.deepEqual(await page.evaluate(() => events), ['error', 'idle', 'verifying', 'error', 'idle', 'failed']);
});

test('reset invalidates stale verification, reduced motion and disabled state work', async t => {
  const { page, input } = await mount(t, 'reduce');
  await input.fill('0000');
  await page.evaluate(() => reset());
  await page.locator('[data-status=idle]').waitFor();
  await input.fill('1234');
  await page.evaluate(() => { requests[0].resolve(true); requests[1].resolve(false); });
  await page.waitForFunction(() => events.includes('failed'));
  assert.deepEqual(await page.evaluate(() => events), ['verifying', 'idle', 'verifying', 'error', 'idle', 'failed']);
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  await page.evaluate(() => render(false));
  await page.locator('input:disabled').waitFor();
  assert.equal(await input.isEditable(), false);
});

test('unmount during an orbit cancels completion callbacks', async t => {
  const { page, input } = await mount(t);
  await input.fill('5678');
  await page.waitForFunction(() => document.querySelector('[style*="dotted"]'));
  await page.evaluate(() => {
    unmount();
    requests[0].resolve(true);
  });
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => events), ['verifying']);
});

for (const [outcome, callback] of [
  ['success', 'ok 1234'], ['error', 'failed'],
  ['warning', 'warned'], ['connection-error', 'disconnected'],
]) {
  test(`${outcome} dispatches only its own callback and respects the input lock`, async t => {
    const { page, input } = await mount(t);
    await input.fill('1234');
    await page.evaluate(result => requests[0].resolve(result), outcome);
    await page.waitForFunction(name => events.includes(name), callback);
    const failed = outcome === 'error';
    assert.deepEqual(await page.evaluate(() => events),
      ['verifying', outcome, ...(failed ? ['idle'] : []), callback]);
    assert.equal(await input.inputValue(), failed ? '' : '1234');
    assert.equal(await input.isEditable(), failed);
    if (!failed) {
      await page.evaluate(() => verify());
      assert.equal(await page.evaluate(() => requests.length), 1);
      assert.equal(await input.getAttribute('aria-invalid'), 'false');
      assert.equal(await page.getByTestId('otp').getAttribute('data-status'), outcome);
    }
    await page.evaluate(() => reset());
    await page.locator('[data-status=idle]').waitFor();
    assert.equal(await input.inputValue(), '');
    assert.equal(await page.locator('svg').count(), 0);
  });
}

test('manual input waits for verify or Enter and blocks repeated submissions', async t => {
  const { page, input } = await mount(t);
  await page.evaluate(() => render(true, false));
  await input.fill('0123');
  assert.equal(await page.evaluate(() => requests.length), 0);
  assert.equal(await input.isEditable(), true);
  await input.press('Enter');
  await input.press('Enter');
  await page.evaluate(() => { verify(); verify(); });
  assert.deepEqual(await page.evaluate(() => requests.map(r => r.code)), ['0123']);
  await page.evaluate(() => requests[0].resolve('error'));
  await page.waitForFunction(() => events.includes('failed'));
  await input.fill('9876');
  assert.equal(await page.evaluate(() => requests.length), 1);
  await page.evaluate(() => { verify(); verify(); });
  assert.deepEqual(await page.evaluate(() => requests.map(r => r.code)), ['0123', '9876']);
  await page.evaluate(() => requests[1].resolve(true));
  await page.waitForFunction(() => events.includes('ok 9876'));
});

for (const [outcome, message, callback] of [
  ['warning', 'Verification warning.', 'warned'],
  ['connection-error', 'Connection error. The code could not be verified.', 'disconnected'],
]) {
  test(`${outcome} supports reduced motion, custom colors and accessible feedback`, async t => {
    const { page, input } = await mount(t, 'reduce');
    await page.evaluate(() => render(true, true, {
      warningColor: '#123456', connectionErrorColor: '#123456',
      warningDurationMs: 30000, connectionErrorDurationMs: 30000,
    }));
    await input.fill('1234');
    await page.evaluate(value => requests[0].resolve(value), outcome);
    await page.waitForFunction(name => events.includes(name), callback);
    assert.equal(await page.getByRole('status').textContent(), message);
    assert.equal(await page.locator('svg').getAttribute('stroke'), '#123456');
    assert.equal(await page.locator('polyline').first().getAttribute('stroke-dashoffset'), '0');
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  });

  test(`reset interrupts the ${outcome} drawing and cancels its callback`, async t => {
    const { page, input } = await mount(t);
    await page.evaluate(() => render(true, true, { warningDurationMs: 600, connectionErrorDurationMs: 600 }));
    await input.fill('1234');
    await page.evaluate(value => requests[0].resolve(value), outcome);
    await page.waitForFunction(() => {
      const offset = Number(document.querySelector('polyline')?.getAttribute('stroke-dashoffset'));
      return offset > 0 && offset < 1;
    });
    await page.evaluate(() => reset());
    await page.locator('[data-status=idle]').waitFor();
    await input.fill('5678');
    await page.evaluate(() => requests[1].resolve('success'));
    await page.waitForFunction(() => events.includes('ok 5678'));
    await page.waitForTimeout(250);
    assert.deepEqual(await page.evaluate(() => events),
      ['verifying', outcome, 'idle', 'verifying', 'success', 'ok 5678']);
  });
}

test('a late warning cannot replace a connection error and the field never retries', async t => {
  const { page, input } = await mount(t);
  await input.fill('2222');
  await page.evaluate(() => reset());
  await page.locator('[data-status=idle]').waitFor();
  await input.fill('3333');
  await page.evaluate(() => requests[1].resolve('connection-error'));
  await page.waitForFunction(() => events.includes('disconnected'));
  await page.evaluate(() => requests[0].resolve('warning'));
  await page.waitForTimeout(350);
  assert.deepEqual(await page.evaluate(() => events),
    ['verifying', 'idle', 'verifying', 'connection-error', 'disconnected']);
  assert.equal(await page.evaluate(() => requests.length), 2);
});

test('unmount during warning suppresses the pending callback', async t => {
  const { page, input } = await mount(t);
  await input.fill('2222');
  await page.evaluate(() => requests[0].resolve('warning'));
  await page.locator('[data-status=warning]').waitFor();
  await page.evaluate(() => unmount());
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => events), ['verifying', 'warning']);
});

async function paste(input, text) {
  await input.evaluate((el, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', value);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);
}

async function assertRejected(page, input, expectedLength, actualLength) {
  await page.waitForFunction(() => rejections.length > 0 && events.includes('idle'));
  assert.deepEqual(await page.evaluate(() => rejections), [
    { type: 'too-long', expectedLength, actualLength },
  ]);
  assert.deepEqual(await page.evaluate(() => requests), []);
  assert.deepEqual(await page.evaluate(() => events), ['error', 'idle']);
  assert.equal(await input.inputValue(), '');
  assert.equal(await input.isEditable(), true);
  assert.equal(await page.evaluate(() => changes.at(-1)), '');
}

for (const [length, valid, normalized, oversized, count] of [
  [6, '123456', '123456', '12345678', 8],
  [6, '٠١٢٣٤٥', '012345', '٠١٢٣٤٥٦٧', 8],
  [6, '123-456', '123456', '1234-5678', 8],
  [6, '٠1۲ ٣-۴5', '012345', '٠1۲ ٣-۴5۶٧', 8],
  [16, '0123456789012345', '0123456789012345', '01234567890123456', 17],
  [1, '٠', '0', '۰۱', 2],
]) {
  test(`automatic paste rejects ${oversized} in full and accepts ${valid} on retry`, async t => {
    const { page, input } = await mount(t, 'reduce');
    await page.evaluate(n => render(true, true, {}, n), length);
    await page.waitForFunction(() => changes.length > 0);
    assert.equal(await input.getAttribute('maxlength'), null);
    await page.evaluate(() => { events.length = 0; changes.length = 0; });
    await paste(input, oversized);
    await assertRejected(page, input, length, count);
    assert.deepEqual(await page.evaluate(() => changes), ['']);
    await paste(input, valid);
    await page.waitForFunction(() => requests.length === 1);
    assert.deepEqual(await page.evaluate(() => requests.map(r => r.code)), [normalized]);
    assert.equal(await input.inputValue(), normalized);
  });
}

test('manual rejection clears the previous complete PIN, shakes, and prevents stale submission', async t => {
  const { page, input } = await mount(t);
  await page.evaluate(() => render(true, false, { errorDurationMs: 400 }, 6));
  await input.fill('654321');
  await page.evaluate(() => { events.length = 0; changes.length = 0; });
  await paste(input, '1234-5678');
  await page.locator('[data-status=error]').waitFor();
  assert.equal(await input.inputValue(), '');
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  assert.equal(await page.getByRole('status').textContent(), 'Expected 6 digits, but received 8.');
  const box = page.locator('[aria-hidden="true"] > div').first();
  const initialX = await box.evaluate(el => el.offsetLeft);
  await page.waitForFunction(x => {
    const el = document.querySelector('[aria-hidden="true"] > div');
    return Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41 - x) > 0.5;
  }, initialX);
  await page.evaluate(() => verify());
  await assertRejected(page, input, 6, 8);
  assert.deepEqual(await page.evaluate(() => changes), ['']);
  await input.press('Enter');
  await page.waitForFunction(() => events.length === 4);
  assert.deepEqual(await page.evaluate(() => requests), []);
  assert.equal(await page.evaluate(() => events.includes('failed')), false);
});

test('autofill and mobile input events cannot submit an oversized prefix', async t => {
  const { page, input } = await mount(t);
  await page.evaluate(() => render(true, true, {}, 6));
  await input.fill('01');
  await page.evaluate(() => { events.length = 0; changes.length = 0; });
  await input.fill('۰۱۲-٣٤٥ 67');
  await assertRejected(page, input, 6, 8);
  assert.deepEqual(await page.evaluate(() => changes), ['']);
  await input.fill('012345');
  await page.waitForFunction(() => requests.length === 1);
  assert.equal(await page.evaluate(() => requests[0].code), '012345');
});

for (const automatic of [true, false]) {
  test(`typing beyond the last slot rejects the whole burst (autoVerify=${automatic})`, async t => {
    const { page, input } = await mount(t, 'reduce');
    await page.evaluate(auto => render(true, auto, {}, 6), automatic);
    await page.waitForFunction(() => changes.length > 0);
    await page.evaluate(() => { events.length = 0; });
    await page.keyboard.type('12345678');
    await assertRejected(page, input, 6, 8);
  });
}

test('reset and edits cancel pending keyboard submission', async t => {
  const { page, input } = await mount(t);
  await page.keyboard.type('1234');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(350);
  assert.equal(await input.inputValue(), '123');
  await page.keyboard.type('4');
  await page.evaluate(() => reset());
  await page.waitForTimeout(350);
  assert.equal(await input.inputValue(), '');
  assert.deepEqual(await page.evaluate(() => requests), []);
});

test('a separator following the last digit cannot trigger early verification', async t => {
  const { page, input } = await mount(t, 'reduce');
  await page.keyboard.type('1234-56');
  await assertRejected(page, input, 4, 6);
});
