# RESEEPE

RESEEPE is a mobile-first food discovery and social cooking app built with React, Vite, and Capacitor.

## Test on iPhone or iPad without a Mac

The app can be tested as an installable web app on iOS:

1. Deploy the project to its HTTPS site (for example, using the Vercel project connected to this repository).
2. Open the deployed URL in Safari on the iPhone or iPad.
3. Tap **Share** → **Add to Home Screen** → **Add**.
4. Launch **Reseepe** from the Home Screen. Repeat on each iOS device you want to test.

This uses the same deployed app and backend as the website, so an internet connection and the deployment's environment configuration are required. Changes are available after the site is redeployed; close and reopen the Home Screen app to load them.

## Native iOS app

The Capacitor iOS project is in `ios/`. Its web assets are generated from the root app when running `npm run build` and `npx cap sync ios`. Building, signing, installing, or distributing a native iOS app requires Xcode on macOS and, for distribution to other devices, Apple signing credentials. Those Apple-only steps cannot be run on Windows.

## Development

Install dependencies with `npm install`, then run `npm run dev` to start the Vite development server. Use `npm run build` to create a production build and `npm test` to run the tests.
