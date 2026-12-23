# Explory

Lightweight iPhone and Android app that draws a local hexagon heat map of places you have been. Visited tiles come from a Google Timeline / Location History export, not from live GPS. Live GPS is still used for your current position, home tile, and activities.

Google does not offer a public API that lets a third-party app read Timeline or Location History. Explory therefore cannot pull that history live. You export a JSON file on the phone and import it in the app.

## Requirements

- Node.js 22+
- npm
- [Expo Go](https://expo.dev/go) on a phone, or Android Studio / Xcode for a native build
- Google Maps Timeline turned on, so the phone has history to export

No Google Maps SDK key is required. The hex heat map sits on an original parchment-and-ink map drawn from OpenStreetMap geography. **Open in Google Maps** still launches the Google Maps app with a directions URL.

Map data is from OpenStreetMap, licensed under the Open Database License (ODbL). Tiles come from OpenFreeMap, using the OpenMapTiles schema. The app shows the attribution **OpenFreeMap © OpenMapTiles · Data from OpenStreetMap**, linked to the OpenStreetMap copyright page. The parchment, ink, and land colors are an original Explory style.

## Export Timeline

Timeline is stored on each signed-in phone. Export from the phone that recorded the history. Google’s current help pages describe these steps:

**Android**

1. Open the Settings app.
2. Tap Location, then Location services, then Timeline.
3. Tap Export Timeline data, then Continue.
4. Choose a storage location and tap Save.

The file is usually `Timeline.json`.

**iPhone**

1. Open the Google Maps app.
2. Tap your profile picture or initial, then Settings, then Location & Privacy.
3. Tap Export Timeline data.
4. Save `location-history.json` to Files.

Google Takeout used to provide `Records.json` and Semantic Location History files. After Timeline moved onto the phone, Takeout often returns only settings or an encrypted backup that other apps cannot read. Explory still accepts those older Takeout JSON files if you already have them.

Encrypted Timeline backups in Google Maps can be restored into Google Maps. They are not a readable export.

## Run

```bash
npm install
npx expo start
```

Then:

- Scan the QR code with Expo Go, or
- Press `a` for Android, or
- Press `i` for the iOS simulator (macOS)

Grant **foreground** location permission when asked. The hex map stays on screen. Open **Menu**, tap **Import Timeline**, then **Choose file** and pick the exported JSON. Explory maps those points onto hexes, counts a visit when consecutive points enter a hex, replaces the stored heat map, and shows a short result or error. After import, a calendar opens so you can pick a day and see only the hexes visited that day. **Visit calendar** stays in **Menu**, and **Show all days** returns to the full heat map. Explory does not fetch Timeline automatically.

The hex grid covers the screen until tiles are too small. Hexes stay aligned to real geography on the parchment map. Pan to move, and use the + / − controls. After you pan, a locate control recenters on GPS.

Set a home tile from **Menu** while standing on it. Going more than two tiles away starts an activity. End it from **Menu**, or by walking back onto the home tile. When an activity ends, you can add a description, and you can edit that description later from **Activities**.

From **Menu**, pick a destination, add checkpoints, and read the route distance. **Open in Google Maps** launches the Google Maps app with that destination and those stops. Distance is the straight-line total through the selected points, so the app does not call the Directions API.

## Scripts

```bash
npm start          # Expo dev server
npm run android    # open Android
npm run ios        # open iOS
npm test           # hex grid, heat map, Timeline import, visit days, Mercator map, activity, and route unit tests
npm run typecheck  # TypeScript
```

## What this app does

- Cross-platform Expo app for iPhone and Android
- Local hex heat map with no Google Maps SDK
- Original parchment-and-ink background map from OpenStreetMap geography
- Import of Timeline / Takeout JSON exports
- Calendar filter for hexes visited on a chosen day
- Foreground location for current position, home tile, and activities
- Home tile, activity sessions, and activity descriptions
- Destination, checkpoints, route distance, and Google Maps add-stop handoff
- Visited hex count persisted on the device

Out of scope here: home-server web app, path planning, treasures, health stats, watches, background activity detection, and shareable summaries.
