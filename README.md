# otp-animated-fields

Animated one-time code input for React web and React Native. The digits orbit during verification, then show a check mark, shake on invalid input, or turn into a warning or connection error icon.

**[Try the live demo](https://hisham2630.github.io/otp-animated-fields/)** · Select a sample, type it, or paste it into the field. Try [keeping a PIN for correction](#keep-a-pin-for-correction) with fixed or [variable-length PINs](#variable-length-prepaid-pins).

<table>
  <tr>
    <th scope="col">Typing</th>
    <th scope="col">Verifying</th>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/typing-dark.png">
        <img src="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/typing-light.png" alt="Three digits entered with the cursor in the fourth box" width="480">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/verifying-dark.png">
        <img src="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/verifying-light.png" alt="Six digits orbit a dotted ring while the code is checked" width="480">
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
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/success-dark.png">
        <img src="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/success-light.png" alt="A green check mark replaces the digits" width="480">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/failure-dark.png">
        <img src="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/failure-light.png" alt="The six boxes glow red as they shake before the code clears" width="480">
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
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/warning-dark.png">
        <img src="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/warning-light.png" alt="Amber triangle with a rounded outline and exclamation mark" width="480">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/connection-error-dark.png">
        <img src="https://raw.githubusercontent.com/hisham2630/otp-animated-fields/56c507e0e017286068b6dc02797e5fc2fa050a70/docs/screenshots/connection-error-light.png" alt="Slate-blue Wi-Fi arcs crossed by a diagonal slash" width="480">
      </picture>
    </td>
  </tr>
</table>

Inspired by Flutter [`otp_animated_fields`](https://pub.dev/packages/otp_animated_fields) ([source](https://github.com/draz26648/otp_animated_fields)). Implemented in TypeScript.

## Install

```bash
npm install otp-animated-fields
```

For React web, import from `otp-animated-fields/web`. For React Native, import from `otp-animated-fields`.

## Code length

Set `length` on React web or React Native. It defaults to `6` and accepts a positive integer. Long codes wrap into two rows when space is tight. Changing the length clears the field and ignores any pending result.

Both platforms convert Arabic-Indic and Persian digits to Western digits before display and verification. For example, `٠١٢٣٤٥` and `۰۱۲۳۴۵` both become `012345`. Leading zeros are preserved in `onCodeChange`, `onVerify`, and `onVerified`.

```tsx
<OtpAnimatedField length={16} onVerify={checkCode} />
```

### Variable-length prepaid PINs

Set `dynamicLength` when the number of digits is unknown. The field starts with one empty box. Each digit adds a new trailing box until you reach the maximum. Backspace removes unused boxes. The boxes stay centered and wrap on narrow screens, with digits ordered left to right even in RTL layouts.

| Prop | Default | Behavior |
| --- | --- | --- |
| `dynamicLength` | `false` | Enables variable length. The fixed `length` prop is ignored while enabled. |
| `minLength` | `1` | Fewest digits eligible for verification in dynamic mode. |
| `maxLength` | `16` | Most digits accepted in dynamic mode. |

Both limits must be positive integers with `minLength <= maxLength`. Changing the mode or active limits clears the field and discards pending results. Editing the PIN or resizing its container keeps the same input.

Dynamic mode always waits for **Verify**, **Enter**, or the mobile keyboard's **Done** action, even if `autoVerify` is true or the PIN reaches the maximum. Connect your Verify button to `ref.current?.verify()`. A short PIN stays editable after error feedback. During verification only the entered digits orbit, and repeated submissions are ignored. Use `ref.current?.reset()` to return to one empty box.

In the [local demo](#development), enable **Dynamic Length** with the default limits and paste `٠۰48-۲۹16`. The field displays `00482916`. Delete the last digit, type it again, then choose **Verify** for success. The other three samples demonstrate error, warning and connection error. Adjust **Min** and **Max** to try a different range.

#### React web

```tsx
import { useRef } from 'react';
import { OtpAnimatedField, type OtpAnimatedFieldRef, type OtpVerifyResult } from 'otp-animated-fields/web';

function PrepaidPin({ handleVerify }: { handleVerify: (pin: string) => Promise<OtpVerifyResult> }) {
  const field = useRef<OtpAnimatedFieldRef>(null);
  return (
    <>
      <OtpAnimatedField
        ref={field}
        dynamicLength
        minLength={1}
        maxLength={16}
        autoVerify={false}
        aria-label="Prepaid card PIN"
        onVerify={handleVerify}
      />
      <button type="button" onClick={() => field.current?.verify()}>Verify</button>
      <button type="button" onClick={() => field.current?.reset()}>Reset</button>
    </>
  );
}
```

#### React Native

```tsx
import { useRef } from 'react';
import { Button } from 'react-native';
import { OtpAnimatedField, type OtpAnimatedFieldRef, type OtpVerifyResult } from 'otp-animated-fields';

function PrepaidPin({ handleVerify }: { handleVerify: (pin: string) => Promise<OtpVerifyResult> }) {
  const field = useRef<OtpAnimatedFieldRef>(null);
  return (
    <>
      <OtpAnimatedField
        ref={field}
        dynamicLength
        minLength={1}
        maxLength={16}
        autoVerify={false}
        onVerify={handleVerify}
      />
      <Button title="Verify" onPress={() => field.current?.verify()} />
      <Button title="Reset" onPress={() => field.current?.reset()} />
    </>
  );
}
```

### Oversized PINs and codes

Both platforms count digits after converting numeral systems and removing separators such as spaces and hyphens. For a six-digit field, `٠١٢-٣٤٥` becomes `012345`. Pasting `1234-5678` rejects all eight digits, clears any previous code, and shakes the empty boxes in red. The field then becomes editable again. Reduced motion skips the shake.

Rejection calls `onCodeChange('')` and the optional `onInputRejected` callback. It never calls `onVerify` or `onFailed`. The rejection object contains only the reason and the two lengths. In dynamic mode, `expectedLength` is the maximum and `actualLength` counts all digits in the attempted edit. Pasting replaces the current selection or inserts at the caret. An edit that exceeds the maximum clears the entire PIN. Both package entry points export the `OtpInputRejection` type.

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

By default, success, warning, and connection error stay visible and lock the field until `ref.current?.reset()`. To distinguish a connectivity issue from an invalid code, catch the relevant error in your verifier and explicitly return `'connection-error'`. Unhandled rejections still trigger `onFailed()`.

The demo uses this local verifier. Replace it with your application's verification request.

```ts
async function checkCode(code: string): Promise<OtpVerifyResult> {
  if (code === '482916') return 'success';
  if (code === '222222') return 'warning';
  if (code === '333333') return 'connection-error';
  return 'error';
}
```

### Keep a PIN for correction

On React web and React Native, pass the outcomes that should return to editing. Omitting `preserveCodeOn` or passing `[]` keeps the defaults above. Both entry points export the `OtpPreservableOutcome` type and accept a readonly array.

```tsx
<OtpAnimatedField
  ref={field}
  preserveCodeOn={['error', 'warning', 'connection-error']}
  onVerify={checkCode}
/>
```

- **Error** includes `false` and rejected promises. The boxes return and finish shaking with the digits intact. Short submissions and oversized edits keep their existing validation behavior.
- **Warning and connection error** finish drawing and pulsing before the digits expand back into their boxes. The field stays locked during the animation. Reduced motion skips the movement.
- **Success** always shows the check mark and stays locked. Call `field.current?.reset()` to clear everything, including any pending return or submission.

For a preserved result, `onStatusChanged` reports `verifying`, the outcome, then `idle`. The matching result callback fires once after the return. Restoring the existing value does not emit `onCodeChange`. The enabled input regains focus with the caret at the end. Tap or click a digit to select it, type to replace it, or use the keyboard to move, select and delete. Digits stay left to right in RTL layouts. In dynamic mode the trailing empty box returns when there is room.

Paste a full fixed-length code to replace the current PIN. During dynamic correction, a multi-digit paste replaces the PIN unless you selected a range of multiple digits to edit. Use Select All to replace the entire value with a single digit. Arabic-Indic, Persian and Western digits work together and leading zeros are kept.

Restoring, refocusing or re-entering the same PIN never automatically resubmits it. A **different** complete fixed-length code follows `autoVerify`. Use `ref.current?.verify()`, Enter or the keyboard's Done action to explicitly retry. Dynamic mode always requires submission. For operations such as prepaid card activation, disable automatic verification and use `enabled={false}` while your app checks an uncertain transaction's status. Only allow another submission after resolving that status.

The field keeps digits in component memory only. It writes no PINs to storage or logs. Treat the code passed to your callbacks as sensitive.

In the demo, turn on **Error** under **Keep PIN after**, then choose the Error sample. Select any digit after the shake. The Warning and Connection Error switches work independently.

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

In fixed-length mode, `autoVerify` defaults to `true`. When a single keystroke completes the code, the field waits 300 ms for another edit before submitting. This lets it reject a longer sequence typed in one burst. A pause at the configured length can still trigger verification. For fixed-length codes that need confirmation, use `autoVerify={false}` so the user can review every digit before submitting.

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

The durations control the icon transitions after verification. Preserved outcomes use `morphDurationMs` for the return to the boxes. Other icons remain visible.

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

`npm test` runs the geometry checks and React Native component tests. Run `npm run test:native` to run only the native tests, which simulate the native host views and Reanimated timing. The web tests run in a real browser.

Run `npm run screenshots` to refresh the light and dark previews from the React web component. To use an existing Chrome installation, set `PLAYWRIGHT_CHANNEL=chrome` for the web tests or screenshots.

## License

MIT
