import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { OtpAnimatedField, otpThemeDark, otpThemeLight } from 'otp-animated-fields/web';

const presets = [
  { outcome: 'success', label: 'Success', code: '482916' },
  { outcome: 'error', label: 'Error', code: '111111' },
  { outcome: 'warning', label: 'Warning', code: '222222' },
  { outcome: 'connection-error', label: 'Connection Error', code: '333333' },
];
const labels = {
  idle: 'Ready',
  verifying: 'Verifying…',
  success: 'Code verified',
  error: 'Incorrect code',
  warning: 'Verification warning',
  'connection-error': 'Connection error',
};

function Icon({ name }) {
  const paths = {
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
    moon: 'M21 13a9 9 0 0 1-10-10 9.2 9.2 0 1 0 10 10Z',
    reset: 'M3 4v6h6M3.5 10A8.5 8.5 0 1 1 5 17',
    success: 'M8 12l3 3 5-6M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
    warning: 'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3ZM12 9v4m0 4h.01',
    'connection-error': 'M3 3l18 18M2 8l2-1.5M9 5a16 16 0 0 1 13 3M5 12l3-2m6 0q3 .5 5 2M8 16q3-2 5-1m-1 5h.01',
    error: 'M9 9l6 6m0-6-6 6M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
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
  const [length, setLength] = useState(6);
  const samples = presets.map(item => ({
    ...item,
    code: item.code.repeat(Math.ceil(length / item.code.length)).slice(0, length),
  }));
  const [status, setStatus] = useState('idle');
  const [autoVerify, setAutoVerify] = useState(true);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const field = useRef(null);
  const busy = status === 'verifying' || status === 'error';

  function reset() {
    field.current.reset();
    document.getElementById('sample-code').focus();
  }

  function tryCode(code) {
    // Commit the reset first so selecting the same sample twice also fires input.
    flushSync(reset);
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
        <p id="hint">Choose a sample or enter {length} {length === 1 ? 'digit' : 'digits'}.</p>
        <section aria-label="Try the OTP field">
          <div className="toolbar">
            <span className="status" data-state={error ? 'error' : status}>
              {error || labels[status]}
            </span>
            <button onClick={reset}><Icon name="reset" />Reset</button>
          </div>
          <OtpAnimatedField
            ref={field}
            length={length}
            id="sample-code"
            className="field"
            aria-label="Demo code"
            aria-describedby="hint"
            theme={dark ? otpThemeDark : otpThemeLight}
            autoVerify={autoVerify}
            onVerify={async value => samples.find(item => item.code === value)?.outcome ?? 'error'}
            onCodeChange={value => { setCode(value); setError(''); }}
            onInputRejected={({ expectedLength, actualLength }) =>
              setError(`Expected ${expectedLength} ${expectedLength === 1 ? 'digit' : 'digits'}, but received ${actualLength}.`)}
            onStatusChanged={setStatus}
            onFailed={() => setError('Incorrect code. Try again.')}
          />
          <div className="mode">
            <select aria-label="Code length" value={length}
              onChange={event => setLength(Number(event.target.value))}>
              {Array.from({ length: 16 }, (_, i) => (
                <option key={i} value={i + 1}>{i + 1} {i === 0 ? 'digit' : 'digits'}</option>
              ))}
            </select>
            <label>
              <input type="checkbox" role="switch" checked={autoVerify}
                onChange={event => { setAutoVerify(event.target.checked); reset(); }} />
              Auto verify
            </label>
            {!autoVerify && (
              <button disabled={status !== 'idle' || code.length !== length}
                onClick={() => field.current.verify()}>Verify</button>
            )}
          </div>
          <div className={length > 12 ? 'actions long' : 'actions'}>
            {samples.map(item => (
              <button key={item.code} disabled={busy} aria-pressed={code === item.code}
                data-outcome={item.outcome} onClick={() => tryCode(item.code)}>
                <Icon name={item.outcome} />
                <span>{item.label}</span>
                <code>{item.code}</code>
              </button>
            ))}
          </div>
        </section>
        <p className="note"><Icon name="lock" />Use sample digits only. Verification runs in your browser.</p>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<Demo />);
