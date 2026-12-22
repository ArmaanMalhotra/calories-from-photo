# Run Calories from Photo

[Try the sample](https://armaanmalhotra.github.io/calories-from-photo/sample.html) to explore the portion editor. For the full app, use the [hosted web version](https://armaanmalhotra.github.io/calories-from-photo/) or start a local build.

## Local development

Install Node.js and npm. From the repository root run

```sh
cd app
npm ci
npx expo start
```

On macOS, `Start App.command` is a shortcut for starting the development server. To use the web build instead, run `npx expo start --web`.

## On iPhone

1. Install a version of Expo Go compatible with SDK 58.
2. Connect the computer and phone to the same Wi-Fi network.
3. Scan the terminal QR code with the iPhone camera and open it in Expo Go.
4. If the network isolates devices, stop the server and use `npx expo start --tunnel` from `app/` on a trusted development machine.

## Optional model connection

Choose a provider in **Settings**, enter its API key and use **Test**. A photo or text estimate sends input to that provider. Check its data policy and usage limits first. Keep the key out of source control and screenshots.

If a barcode scan fails, check camera permission or enter the barcode manually. For a rejected key, check the selected provider and remove any surrounding whitespace. Quota errors require an available model or more quota.
