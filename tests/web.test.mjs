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
        window.requests = [];
        window.unmount = () => root.unmount();
        window.reset = () => ref.current.reset();
        window.verify = () => ref.current.verify();
        window.render = (enabled = true) => root.render(
          <StrictMode>
            <OtpAnimatedField ref={ref} length={4} autoFocus testID="otp" enabled={enabled}
              theme={{ morphDurationMs: 80, minVerifyingMs: 110, successDurationMs: 100, errorDurationMs: 100 }}
              onVerify={code => new Promise((resolve, reject) => requests.push({ code, resolve, reject }))}
              onStatusChanged={status => events.push(status)}
              onCodeChange={code => changes.push(code)}
              onVerified={code => events.push('ok ' + code)}
              onFailed={() => events.push('failed')} />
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
