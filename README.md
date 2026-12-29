# Plan-B

Plan B helps groups of friends choose an outing in Athens based on their shared interests, budget, available time, mood, and preferred area. The app supports English and Greek, with multiple people entering preferences on one shared device.

## Athens planning app

This React + TypeScript application supports groups of 2–8 friends planning together on one shared device. Create a group, pass the device from person to person to add names and individual budget/time/mood/activity preferences, choose or type an Athens area, review or edit answers, and browse ranked activity ideas. Suggested areas include Pangrati, Syntagma, Kolonaki, Koukaki, Exarchia, Gazi, Monastiraki, Marousi, and Nea Smyrni; any other area can be entered manually. Budget can be selected from ranges or entered as a custom per-person maximum. Activity interests can be mixed across cafés, restaurants, nightlife, museums/culture, sightseeing, shopping, sports, entertainment, and parks/outdoors.

Recommendations are generated locally from the group's answers and selected area. They are general activity ideas, not live business listings; the app does not request device location or use geocoding, maps, coordinates, or external location APIs.

The session and selected area are saved in this browser's local storage. Shortlist entries persist separately and can be revisited or removed from the recommendations screen. Invitation links, group codes, cross-device syncing, accounts, and real-time communication are not supported.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. To create a production build, run `npm run build`.

## Test the planning flow

1. Run `npm run dev`.
2. Create a group and enter each participant's preferences on the same device.
3. Choose a suggested Athens area or type another area and select **Use this area**.
4. Review the group's answers and select **Find our perfect plan**.
5. Filter activity ideas by category or save ideas to the shortlist.

Automated tests run with `npm test`; the production build runs with `npm run build`.

## Project structure

- `src/App.tsx` contains the screen flow and reusable UI components.
- `src/recommendations.ts` ranks local activity ideas against the group's preferences and selected area.
- `src/data.ts` contains the preference and activity-category choices.
- `src/i18n.ts` contains English/Greek UI strings.
- `src/styles.css` contains the responsive visual system and screen styles.
- `public/fonts` contains the bundled visual assets.
