# Explory

Lightweight iPhone and Android app that shows Google Maps with a hexagon grid. When the phone GPS reports that you have walked into a hex, that tile is marked discovered and kept on the device. Repeat visits build a heat map. You can set a home tile and record activities that start when you go more than two tiles away.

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

The map stays mounted, follows the user with the native camera when Follow me is on, and avoids extra camera animations so Google Maps tile requests stay low.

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

Set a home tile while standing on it. Going more than two tiles away starts an activity. End it with **End activity**, or by walking back onto the home tile. When an activity ends, you can add a description, and you can edit that description later from **Activities**.

Pick a destination on the map, add checkpoints, and read the route distance in the app. **Open in Google Maps** launches the Google Maps app with that destination and those stops. Distance is the straight-line total through the selected points, so the app does not call the Directions API.

## Scripts

```bash
npm start          # Expo dev server
npm run android    # open Android
npm run ios        # open iOS
npm test           # hex grid, heat map, activity, and route unit tests
npm run typecheck  # TypeScript
```

## What this app does

- Cross-platform Expo app for iPhone and Android
- Google Maps (`PROVIDER_GOOGLE`) with a hex overlay that covers the screen until tiles are too small
- Foreground location permission and live position
- Marks the hex you are standing in as discovered
- Heat map of visit counts, persisted on the device
- Home tile, activity sessions, and activity descriptions
- Destination, checkpoints, route distance, and Google Maps add-stop handoff
- Simple discovered count

Out of scope here: home-server web app, path planning, treasures, health stats, watches, background activity detection, and shareable summaries.
