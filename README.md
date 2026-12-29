# Plan-B

Plan B helps groups of friends find an outing in Athens based on their shared interests, mood, budget, available time, and preferred area. The app supports English and Greek, with multiple people entering preferences on one shared device.

## Athens planning app

This React + TypeScript application supports groups of 2–8 friends planning together on one shared device. Create a group and choose an occasion, select an Athens area from the dataset, then pass the device from person to person to enter budget/time/mood/activity preferences. Review or edit answers and browse real business listings. The dataset contains 523 curated listings across 33 areas.

Recommendations use the listings in `data/Plan_B_Athens_Starter_Dataset.xlsx`, converted to `src/businessListings.json`. Results are restricted to the selected dataset area and the group's selected activity categories. Mood and available time guide broad category-level ranking. The source does not include prices, hours, or activity durations, so budget cannot be used to filter results reliably. The dataset notes that listings are curated starter data and may need verification for current operation and exact area assignment. The app does not request device location or call external location APIs.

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
3. Select an area from the dataset's area list to continue directly to participant input.
4. Enter each participant's budget/time/mood/activity preferences.
5. Review the group's answers and select **Find our perfect plan**.
6. Browse the editorial-style business listings, expand dataset details, filter by category, or save listings to the shortlist.

Automated tests run with `npm test`; the production build runs with `npm run build`.

## Project structure

- `src/App.tsx` contains the screen flow and reusable UI components.
- `src/businessListings.json` contains the converted business listings from the workbook.
- `src/recommendations.ts` filters dataset listings by area and selected interests and ranks category matches.
- `src/data.ts` contains the preference and activity-category choices.
- `src/i18n.ts` contains English/Greek UI strings.
- `src/styles.css` contains the responsive visual system and screen styles.
- `public/fonts` contains the bundled visual assets.
