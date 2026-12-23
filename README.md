# Explory

Lightweight iPhone and Android app that shows Google Maps with a hexagon grid. When the phone GPS reports that you have walked into a hex, that tile is marked discovered and kept on the device.

This repository currently contains the first mobile slice only: map, hex overlay, foreground location, discovery, and a discovered-tile count.

## Requirements

- Node.js 22+
- npm
- [Expo Go](https://expo.dev/go) on a phone, or Android Studio / Xcode for a native build
- A Google Maps API key for native Google Maps builds (see below)

## Google Maps API key

A Google Maps API key is required for native iOS and Android builds that use Google Maps. Do not commit a real key.

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **Maps SDK for Android** and **Maps SDK for iOS**.
3. Create an API key and restrict it to those APIs and to this app:
   - Android package: `app.explory.mobile`
   - iOS bundle ID: `app.explory.mobile`
4. Copy `.env.example` to `.env` and set:

```bash
GOOGLE_MAPS_API_KEY=your_key_here
```

`app.config.ts` reads `GOOGLE_MAPS_API_KEY` from the environment. Leave the value empty only for local experiments; Google Maps tiles will not load in a native build without a valid key.

Expo Go on Android can show Google Maps with Expo's bundled setup. Expo Go on iOS uses Apple Maps unless you make a development build with `PROVIDER_GOOGLE` and a Maps SDK for iOS key.

## Run

```bash
npm install
cp .env.example .env
# edit .env and add GOOGLE_MAPS_API_KEY
npx expo start
```

Then:

- Scan the QR code with Expo Go, or
- Press `a` for Android, or
- Press `i` for the iOS simulator (macOS)

Grant **foreground** location permission when asked. Walk so GPS moves into a hex; the discovered count increases and stays after you restart the app.

## Scripts

```bash
npm start          # Expo dev server
npm run android    # open Android
npm run ios        # open iOS
npm test           # hex grid and persistence unit tests
npm run typecheck  # TypeScript
```

## What this slice does

- Cross-platform Expo app for iPhone and Android
- Google Maps (`PROVIDER_GOOGLE`) with a hex overlay
- Foreground location permission and live position
- Marks the hex you are standing in as discovered
- Persists discovered hex IDs on the device with AsyncStorage
- Shows a simple discovered count

Out of scope here: home-server web app, path planning, treasures, health stats, watches, background activity detection, and shareable summaries.
