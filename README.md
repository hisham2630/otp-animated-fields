# otp-animated-fields

Animated one-time code input for React on the web and React Native. The boxes orbit while verification runs, then collapse into a check mark on success or return and shake on failure.

**[Try the live demo](https://hisham2630.github.io/otp-animated-fields/)** · Enter `482916` for success or any other six digits for failure. You can also use the demo buttons and switch between light and dark themes.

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

## React web

Use the `/web` entry point with React and React DOM. It includes the styles and uses browser animations. Web apps can omit React Native and Reanimated. In a framework with React Server Components, put the field and its callbacks in a client component.

```tsx
import { useRef, useState } from 'react';
import { OtpAnimatedField, type OtpAnimatedFieldRef } from 'otp-animated-fields/web';

function VerifyCode({ checkCode, onSuccess }: {
  checkCode: (code: string) => Promise<boolean>;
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
      />
      <p id="otp-error" role="alert">{error}</p>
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

## Shared behavior

- `onVerify(code)` runs automatically when the last digit is entered. Return a promise resolving to a boolean. A rejected promise or `false` clears the code after the error animation and calls `onFailed()`.
- `onVerified(code)` runs after the check mark appears. The field stays locked until reset.
- Call `ref.current?.verify()` to verify manually. A short code shakes and stays editable without sending a request.
- Call `ref.current?.reset()` after resending a code. This clears the field and ignores any pending result.
- `onCodeChange(code)` reports edits and clears. `onStatusChanged(status)` reports `idle`, `verifying`, `success`, or `error`.
- Use `enabled={false}` to disable input. Both entry points export `otpThemeLight` (default) and `otpThemeDark`. Override individual colors, dimensions, or timings through `theme`.

## Development

Run `npm run demo` and open [the local demo](http://127.0.0.1:4173/). The demo checks sample codes entirely in the browser.

```bash
npm run typecheck
npm test
npx playwright install chromium
npm run test:web
```

Run `npm run screenshots` to refresh the light and dark previews from the React web component. To use an existing Chrome installation, set `PLAYWRIGHT_CHANNEL=chrome` for the web tests or screenshots.

## License

MIT
