# otp-animated-fields

Animated one-time code input for React web and React Native. The digits orbit during verification, then show a check mark, shake on invalid input, or turn into a warning or connection error icon.

**[Try the live demo](https://hisham2630.github.io/otp-animated-fields/)** · Choose a length from 1 to 16 digits, then select a sample or type its code. Switch off **Auto verify** to try the Verify button or Enter.

<table>
  <tr>
    <th scope="col">Typing</th>
    <th scope="col">Verifying</th>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/typing-dark.png">
        <img src="./docs/screenshots/typing-light.png" alt="Three digits entered with the cursor in the fourth box" width="480">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/verifying-dark.png">
        <img src="./docs/screenshots/verifying-light.png" alt="Six digits orbit a dotted ring while the code is checked" width="480">
      </picture>
    </td>
  </tr>
  <tr>
    <th scope="col">Success</th>
    <th scope="col">Failure</th>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/success-dark.png">
        <img src="./docs/screenshots/success-light.png" alt="A green check mark replaces the digits" width="480">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/failure-dark.png">
        <img src="./docs/screenshots/failure-light.png" alt="The six boxes glow red as they shake before the code clears" width="480">
      </picture>
    </td>
  </tr>
  <tr>
    <th scope="col">Warning</th>
    <th scope="col">Connection error</th>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/warning-dark.png">
        <img src="./docs/screenshots/warning-light.png" alt="Amber triangle with a rounded outline and exclamation mark" width="480">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/connection-error-dark.png">
        <img src="./docs/screenshots/connection-error-light.png" alt="Slate-blue Wi-Fi arcs crossed by a diagonal slash" width="480">
      </picture>
    </td>
  </tr>
</table>

Inspired by Flutter [`otp_animated_fields`](https://pub.dev/packages/otp_animated_fields) ([source](https://github.com/draz26648/otp_animated_fields)). Implemented in TypeScript.

## Install

From a checkout, run `npm install` and `npm pack`. Install the resulting archive in your app.

```bash
npm install /path/to/otp-animated-fields-1.0.0.tgz
```

You can also install a revision that includes web support directly from GitHub. npm runs the web build during preparation.

```bash
npm install github:hisham2630/otp-animated-fields
```

## Code length

Set `length` on React web or React Native. It defaults to `6` and accepts a positive integer. Long codes wrap into two rows when space is tight. Changing the length clears the field and ignores any pending result.

Both platforms convert Arabic-Indic and Persian digits to Western digits before display and verification. For example, `٠١٢٣٤٥` and `۰۱۲۳۴۵` both become `012345`. Leading zeros are preserved in `onCodeChange`, `onVerify`, and `onVerified`.

```tsx
<OtpAnimatedField length={16} onVerify={checkCode} />
```

### Oversized PINs and codes

Both platforms count digits after converting numeral systems and removing separators such as spaces and hyphens. For a six-digit field, `٠١٢-٣٤٥` becomes `012345`. Pasting `1234-5678` rejects all eight digits, clears any previous code, and shakes the empty boxes in red. The field then becomes editable again. Reduced motion skips the shake.

Rejection calls `onCodeChange('')` and the optional `onInputRejected` callback. It never calls `onVerify` or `onFailed`. The rejection object contains only the reason and the two lengths. Both package entry points export its type, `OtpInputRejection`. Use those counts to display a message in your application's language.

```tsx
<OtpAnimatedField
  length={6}
  onVerify={checkCode}
  onCodeChange={() => setMessage('')}
  onInputRejected={({ expectedLength, actualLength }) =>
    setMessage(`Expected ${expectedLength} digits, but received ${actualLength}.`)
  }
/>
```

The field reads the full input before checking its length. If you supply text through a custom keyboard or paste handler, pass it through without truncating it.

## Verification results

Both entry points export `OtpVerifyResult` and `OtpStatus`. Existing boolean verifiers continue to work.

```ts
type OtpVerifyResult = boolean | 'success' | 'error' | 'warning' | 'connection-error';
type OtpStatus = 'idle' | 'verifying' | 'success' | 'error' | 'warning' | 'connection-error';
```

Supply `onVerify(code: string): Promise<OtpVerifyResult>`. The examples below use the demo's default six digits. The demo updates all four samples when you change the length.

| Demo code | Result | Behavior | Optional callback after animation |
| --- | --- | --- | --- |
| `482916` | `true` or `'success'` | The digits collapse into a check mark. | `onVerified(code)` |
| `111111` | `false`, `'error'` or a rejected promise | The boxes return, shake, clear, and become editable. | `onFailed()` |
| `222222` | `'warning'` | An amber triangle draws itself and pulses once. | `onWarning()` |
| `333333` | `'connection-error'` | Wi-Fi arcs and a slash appear with two soft pulses. | `onConnectionError()` |

Success, warning, and connection error stay visible and lock the field until `ref.current?.reset()`. The component never retries verification. To distinguish a connectivity issue from an invalid code, catch the relevant error in your verifier and explicitly return `'connection-error'`. Unhandled rejections still trigger `onFailed()`.

The demo uses this local verifier. Replace it with your application's verification request.

```ts
async function checkCode(code: string): Promise<OtpVerifyResult> {
  if (code === '482916') return 'success';
  if (code === '222222') return 'warning';
  if (code === '333333') return 'connection-error';
  return 'error';
}
```

## React web

Use the `/web` entry point with React and React DOM. It includes the styles and uses browser animations. Web apps can omit React Native and Reanimated. In a framework with React Server Components, put the field and its callbacks in a client component.

```tsx
import { useRef, useState } from 'react';
import { OtpAnimatedField, type OtpAnimatedFieldRef, type OtpVerifyResult } from 'otp-animated-fields/web';

function VerifyCode({ checkCode, onSuccess }: {
  checkCode: (code: string) => Promise<OtpVerifyResult>;
  onSuccess: () => void;
}) {
  const ref = useRef<OtpAnimatedFieldRef>(null);
  const [error, setError] = useState('');

  return (
    <>
      <OtpAnimatedField
        ref={ref}
        length={6}
        autoFocus
        aria-label="Verification code"
        aria-describedby="otp-error"
        theme={{ accentColor: '#13a4ec' }}
        onCodeChange={() => setError('')}
        onVerify={checkCode}
        onVerified={onSuccess}
        onFailed={() => setError('Verification failed. Please try again.')}
        onWarning={() => setError('Check your account before continuing.')}
        onConnectionError={() => setError('Check your connection and start again.')}
      />
      <p id="otp-error" role="alert">{error}</p>
      {error && <button type="button" onClick={() => ref.current?.reset()}>Start again</button>}
    </>
  );
}
```

The field uses a single text input with a numeric keyboard hint and `autocomplete="one-time-code"`. It accepts pasted codes, preserves leading zeros, fits the container, and respects reduced motion. You can set `className` and `style` on the container and `id`, `name`, `aria-label`, and `aria-describedby` on the input. `testID` sets the container's `data-testid`.

## React Native

Use the original package import. Your app needs React, React Native, and `react-native-reanimated` version 3 or later. Configure Metro to transpile the package's TypeScript if needed.

```tsx
import { OtpAnimatedField, otpThemeLight } from 'otp-animated-fields';

<OtpAnimatedField
  length={6}
  autoFocus
  theme={{ ...otpThemeLight, accentColor: '#13a4ec', errorColor: '#ef4444' }}
  testID="verify-otp-field"
  onVerify={async (code) => api.checkOtp(code)}
  onVerified={(code) => { /* navigate */ }}
  onFailed={() => { /* show error */ }}
/>
```

## Manual verification

By default, `autoVerify` is `true`. When a single keystroke completes the code, the field waits 300 ms for another edit before submitting. This lets it reject a longer sequence typed in one burst. A pause at the configured length can still trigger verification. For prepaid cards or other codes that need confirmation, use `autoVerify={false}` so the user can review every digit before submitting.

In manual mode, call `ref.current?.verify()` or press Enter in the web field. Repeated submissions are ignored while verification or its animation is running.

```tsx
import { useRef } from 'react';
import { Button } from 'react-native';
import {
  OtpAnimatedField, type OtpAnimatedFieldRef, type OtpVerifyResult,
} from 'otp-animated-fields';

function ManualCode({ checkCode }: { checkCode: (code: string) => Promise<OtpVerifyResult> }) {
  const ref = useRef<OtpAnimatedFieldRef>(null);
  return (
    <>
      <OtpAnimatedField ref={ref} autoVerify={false} onVerify={checkCode} />
      <Button title="Verify" onPress={() => ref.current?.verify()} />
      <Button title="Reset" onPress={() => ref.current?.reset()} />
    </>
  );
}
```

- Verifying a short code keeps the digits and gives error feedback without calling `onVerify` or `onFailed`.
- `reset()` clears the field and cancels pending animations. Reset and unmount discard stale results. An API request already sent by your verifier may still finish.
- `onCodeChange(code)` reports edits and clears. `onStatusChanged(status)` reports transitions, including `verifying` and the resulting status. Use `enabled={false}` to disable input.
- Both platforms announce verification status to screen readers and respect reduced motion.

## Themes

Both entry points export `otpThemeLight` (default) and `otpThemeDark`. Older theme objects still work. Override only the properties you need. The new defaults in both themes are shown below.

```tsx
<OtpAnimatedField
  onVerify={checkCode}
  theme={{
    ...otpThemeDark,
    warningColor: '#F59E0B',
    connectionErrorColor: '#64748B',
    warningDurationMs: 1000,
    connectionErrorDurationMs: 1100,
  }}
/>
```

The durations control the icon transitions after verification. The icons remain visible after those durations elapse.

## Development

Run `npm run demo` and open [the local demo](http://127.0.0.1:4173/). The demo checks sample codes entirely in the browser.

```bash
npm run typecheck
npm test
npx playwright install chromium
npm run test:web
npm run build
npm run build:demo
```

Run `npm run screenshots` to refresh the light and dark previews from the React web component. To use an existing Chrome installation, set `PLAYWRIGHT_CHANNEL=chrome` for the web tests or screenshots.

## License

MIT
