import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: 'jsx',
    contents: `
      import React from 'react';
      import { createRoot } from 'react-dom/client';
      import { OtpAnimatedField, otpThemeDark, otpThemeLight } from 'otp-animated-fields/web';

      const results = { '482916': 'success', '222222': 'warning', '333333': 'connection-error' };
      const ref = React.createRef();
      window.reset = () => ref.current.reset();
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      createRoot(document.querySelector('main')).render(
        <OtpAnimatedField ref={ref} autoFocus theme={dark ? otpThemeDark : otpThemeLight}
          onVerify={async code => results[code] ?? 'error'} />
      );
    `,
  },
  bundle: true,
  write: false,
});

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
try {
  for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 480, height: 208 },
      deviceScaleFactor: 2,
      colorScheme,
      reducedMotion: 'no-preference',
    });
    await page.setContent(`<!DOCTYPE html>
      <style>
        body { margin: 0; display: grid; align-items: center; height: 100vh; font-family: system-ui; }
        @media (prefers-color-scheme: dark) { body { background: #0d1117; } }
      </style>
      <main></main>`);

    // Stop at specific animation frames, including the brief error before the code clears.
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const input = page.getByRole('textbox');
    async function capture(name, status, elapsed) {
      await page.clock.runFor(elapsed);
      assert.equal(await page.locator('[data-status]').getAttribute('data-status'), status);
      await page.screenshot({ path: `docs/screenshots/${name}-${colorScheme}.png`, animations: 'disabled' });
    }

    await input.fill('482');
    await capture('typing', 'idle', 240);
    await input.fill('482913');
    await capture('verifying', 'verifying', 870);
    await capture('failure', 'error', 1620);
    await page.clock.runFor(800);
    await input.fill('482916');
    await capture('success', 'success', 2600);
    for (const [code, outcome] of [['222222', 'warning'], ['333333', 'connection-error']]) {
      await page.evaluate(() => window.reset());
      await input.fill(code);
      await capture(outcome, outcome, 2700);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
