import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { OtpAnimatedField, otpThemeDark, otpThemeLight } from 'otp-animated-fields/web';

const sample = '482916';
const labels = {
  idle: 'Ready',
  verifying: 'Verifying…',
  success: 'Code verified',
  error: 'Incorrect code',
};

function Icon({ name }) {
  const paths = {
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
    moon: 'M21 13a9 9 0 0 1-10-10 9.2 9.2 0 1 0 10 10Z',
    reset: 'M3 4v6h6M3.5 10A8.5 8.5 0 1 1 5 17',
    success: 'M8 12l3 3 5-6M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
    failure: 'M9 9l6 6m0-6-6 6M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
    arrow: 'M5 19 19 5M6 5h13v13',
    lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  };
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor"
      strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

function Demo() {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const [status, setStatus] = useState('idle');
  const [failed, setFailed] = useState(false);
  const field = useRef(null);
  const busy = status === 'verifying' || status === 'error';

  function reset() {
    field.current.reset();
    setFailed(false);
    document.getElementById('sample-code').focus();
  }

  function tryCode(code) {
    reset();
    // Insert the sample through the same text input a visitor uses.
    const input = document.getElementById('sample-code');
    input.setRangeText(code, 0, input.value.length, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  return (
    <div className={dark ? 'app dark' : 'app'}>
      <header>
        <div className="brand"><img src="./orbit.svg" alt="" width="36" />otp-animated-fields</div>
        <nav>
          <a href="https://github.com/hisham2630/otp-animated-fields">GitHub <Icon name="arrow" /></a>
          <button className="toggle" aria-label={dark ? 'Use light theme' : 'Use dark theme'}
            onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'} /></button>
        </nav>
      </header>
      <main>
        <h1>Animated OTP input</h1>
        <p id="hint">Enter <code>{sample}</code> to verify. Any other six digits will fail.</p>
        <section aria-label="Try the OTP field">
          <div className="toolbar">
            <span className="status" role="status" data-state={failed ? 'error' : status}>
              {failed ? 'Incorrect code. Try again.' : labels[status]}
            </span>
            <button onClick={reset}><Icon name="reset" />Reset</button>
          </div>
          <OtpAnimatedField
            ref={field}
            id="sample-code"
            className="field"
            aria-label="Demo code"
            aria-describedby="hint"
            theme={dark ? otpThemeDark : otpThemeLight}
            onVerify={async code => code === sample}
            onCodeChange={() => setFailed(false)}
            onStatusChanged={setStatus}
            onFailed={() => setFailed(true)}
          />
          <div className="actions">
            <button disabled={busy} onClick={() => tryCode(sample)}><Icon name="success" />Try success</button>
            <button disabled={busy} onClick={() => tryCode('482913')}><Icon name="failure" />Try failure</button>
          </div>
        </section>
        <p className="note"><Icon name="lock" />Use sample digits only. Verification runs in your browser.</p>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<Demo />);
