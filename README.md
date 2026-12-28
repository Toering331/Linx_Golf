# Linx_Golf
Linx Golf App Prototype

A phone-friendly golf scorecard with hole maps, GPS shot tracking and an optional scratch-off challenge game.

**Open the app:** https://toering331.github.io/Linx_Golf/ 

## Files
- `index.html`: the whole app, including the course maps.
- `golf_challenges.json`: the challenge deck. The app loads this file when it opens, so editing it changes the challenges.

- `live.js`: live group rounds, built from `src/live.js`. Rebuild after a change: `npx esbuild src/live.js --bundle --minify --format=iife --target=es2020 --legal-comments=eof --outfile=live.js` (needs `npm install --no-save firebase esbuild`).
- `sw.js`: keeps a copy of the app on the phone so it opens with no signal. Each release needs a new `APP_VERSION` in `index.html`, which refreshes that copy.
- `firestore.rules`: the rules that protect the group round database. Changes must also be published in the Firebase console.
- `tests/`: checks for the rules and for group rounds.

Normal rounds and settings are saved only in the browser on your own phone. Group rounds also store each player's name, tees, cards and strokes in the online database, and anyone with the round's code can see them. GPS shots are never shared.

The Firebase settings in `src/live.js` are public by design. `firestore.rules` is what protects the data.

Lake Cora hole layout is based on map data © OpenStreetMap contributors (https://www.openstreetmap.org/copyright).
