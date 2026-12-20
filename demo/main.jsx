import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { OtpAnimatedField, otpThemeDark, otpThemeLight } from 'otp-animated-fields/web';

const presets = [
  { outcome: 'success', label: 'Success', code: '482916', pin: '00482916' },
  { outcome: 'error', label: 'Error', code: '111111', pin: '1111' },
  { outcome: 'warning', label: 'Warning', code: '222222', pin: '222222222222' },
  { outcome: 'connection-error', label: 'Connection Error', code: '333333', pin: '3333333333333333' },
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
  const [dynamicLength, setDynamicLength] = useState(false);
  const [minLength, setMinLength] = useState(1);
  const [maxLength, setMaxLength] = useState(16);
  const samples = presets.map(item => {
    const pattern = dynamicLength ? item.pin : item.code;
    const size = dynamicLength ? Math.max(minLength, Math.min(maxLength, pattern.length)) : length;
    return { ...item, code: pattern.repeat(Math.ceil(size / pattern.length)).slice(0, size) };
  });
  const [status, setStatus] = useState('idle');
  const [autoVerify, setAutoVerify] = useState(true);
  const [preserveCodeOn, setPreserveCodeOn] = useState([]);
  const [returned, setReturned] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const field = useRef(null);
  const busy = status === 'verifying' || status === 'error' || preserveCodeOn.includes(status);
  const canVerify = dynamicLength ? code.length >= minLength && code.length <= maxLength : code.length === length;

  function reset() {
    field.current.reset();
    document.getElementById('sample-code').focus();
  }

  function finish(outcome) {
    if (preserveCodeOn.includes(outcome)) setReturned(outcome);
    else if (outcome === 'error') setError('Incorrect code. Try again.');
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
        <p id="hint">{dynamicLength
          ? 'Type or paste a sample PIN. Use Backspace to remove digits, then press Enter or Verify.'
          : `Choose a sample or enter ${length} ${length === 1 ? 'digit' : 'digits'}.`}</p>
        <section aria-label="Try the OTP field">
          <div className="toolbar">
            <span className="status" data-state={error ? 'error' : returned || status}>
              {error || (returned ? `${labels[returned]}. Select a digit to replace it.`
                : status === 'error' && dynamicLength && code.length < minLength
                ? `Enter at least ${minLength} ${minLength === 1 ? 'digit' : 'digits'}.`
                : labels[status])}
            </span>
            <button onClick={reset}><Icon name="reset" />Reset</button>
          </div>
          <OtpAnimatedField
            ref={field}
            length={length}
            dynamicLength={dynamicLength}
            minLength={minLength}
            maxLength={maxLength}
            id="sample-code"
            className="field"
            aria-label="Demo code"
            aria-describedby="hint"
            theme={dark ? otpThemeDark : otpThemeLight}
            autoVerify={!dynamicLength && autoVerify}
            preserveCodeOn={preserveCodeOn}
            onVerify={async value => samples.find(item => item.code === value)?.outcome ?? 'error'}
            onCodeChange={value => { setCode(value); setError(''); setReturned(''); }}
            onInputRejected={({ expectedLength, actualLength }) =>
              setError(`Expected ${dynamicLength ? 'at most ' : ''}${expectedLength} ${expectedLength === 1 ? 'digit' : 'digits'}, but received ${actualLength}.`)}
            onStatusChanged={state => { setStatus(state); if (state !== 'idle') setReturned(''); }}
            onFailed={() => finish('error')}
            onWarning={() => finish('warning')}
            onConnectionError={() => finish('connection-error')}
          />
          <div className="mode">
            <label>
              <input type="checkbox" role="switch" checked={dynamicLength}
                onChange={event => setDynamicLength(event.target.checked)} />
              Dynamic Length
            </label>
            {dynamicLength ? (
              <span className="count">{code.length} / {maxLength} digits</span>
            ) : (
              <label>
                <input type="checkbox" role="switch" checked={autoVerify}
                  onChange={event => { setAutoVerify(event.target.checked); reset(); }} />
                Auto verify
              </label>
            )}
          </div>
          <div className="mode limits">
            {dynamicLength ? (
              <>
                <label>Min
                  <select aria-label="Minimum length" value={minLength}
                    onChange={event => setMinLength(Number(event.target.value))}>
                    {Array.from({ length: maxLength }, (_, i) => <option key={i}>{i + 1}</option>)}
                  </select>
                </label>
                <label>Max
                  <select aria-label="Maximum length" value={maxLength}
                    onChange={event => setMaxLength(Number(event.target.value))}>
                    {Array.from({ length: 17 - minLength }, (_, i) => <option key={i}>{minLength + i}</option>)}
                  </select>
                </label>
              </>
            ) : (
              <label>Length
                <select aria-label="Code length" value={length}
                  onChange={event => setLength(Number(event.target.value))}>
                  {Array.from({ length: 16 }, (_, i) => (
                    <option key={i} value={i + 1}>{i + 1} {i === 0 ? 'digit' : 'digits'}</option>
                  ))}
                </select>
              </label>
            )}
            {(dynamicLength || !autoVerify || preserveCodeOn.length > 0 || returned) && (
              <button disabled={status !== 'idle' || !canVerify}
                onClick={() => field.current.verify()}>Verify</button>
            )}
          </div>
          <fieldset className="mode preservation">
            <legend>Keep PIN after</legend>
            {presets.filter(item => item.outcome !== 'success').map(({ outcome, label }) => (
              <label key={outcome}>
                <input type="checkbox" role="switch" checked={preserveCodeOn.includes(outcome)}
                  disabled={status !== 'idle'}
                  onChange={event => setPreserveCodeOn(event.target.checked
                    ? [...preserveCodeOn, outcome]
                    : preserveCodeOn.filter(value => value !== outcome))} />
                {label}
              </label>
            ))}
          </fieldset>
          <div className={(dynamicLength ? maxLength : length) > 12 ? 'actions long' : 'actions'}>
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
