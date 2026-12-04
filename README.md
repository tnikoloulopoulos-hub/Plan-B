# Plan-B
Plan B helps groups of friends find real places and activities in Athens that fit their shared interests, budget, time and mood. The app supports English and Greek, with multiple people entering preferences on one device.

## Athens planning app

This React + TypeScript application supports a group of 2–8 friends planning together on one shared device. Create a group, pass the device from person to person to add names and individual budget/time/mood/activity/distance preferences, select an Athens neighbourhood, review or edit answers, and browse nearby places from Geoapify. Budget can be selected from ranges or entered as a custom per-person maximum. Activity interests can be mixed; results can be filtered across cafés, restaurants, nightlife, museums/culture, sightseeing, shopping, sports, entertainment, and parks/outdoors.

The session and selected coordinates are saved in this browser's local storage. Shortlist entries persist separately and can be revisited or removed from the recommendations screen. Invitation links, group codes, cross-device syncing, accounts, and real-time communication are not supported.

### Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. To create a production build, run `npm run build`.

### Geoapify API configuration

- Copy `.env.example` to `.env.local` and set `VITE_GEOAPIFY_API_KEY` to a Geoapify API key.
- Restart Vite after changing environment variables.
- Vite embeds `VITE_` variables in browser code and requests. The key is visible to users; configure Geoapify HTTP referrer/origin restrictions for the app's development and production domains, and enable only the required Geocoding and Places APIs. Never use a private server credential as a frontend key.
- A deployed static app can build with the deployment owner's configured `VITE_GEOAPIFY_API_KEY`; visitors do not need a development environment or their own key. The public browser key is not a secret, so origin restrictions and usage monitoring are required.
- Geoapify's [official pricing](https://www.geoapify.com/pricing/) currently lists a no-card Free plan with 3,000 credits/day; paid upgrades are optional and are not configured by this project. Check current quotas and terms before a public launch.

### Public hosting

The app is a static Vite site. Build it with `npm run build` and publish `dist/` on a static host. Configure `VITE_GEOAPIFY_API_KEY` in the host's build environment and restrict that browser key to the deployed origin. This repository does not currently publish a live site; deployment requires a hosting account, domain/origin configuration, and the app owner's Geoapify key. Visitors do not enter keys.

### Location and nearby places

- **Geographic scope:** Athens, Greece and its nearby urban neighbourhoods only. Location must be searched and explicitly selected; browser GPS is not used.
- **Geocoding:** Geoapify Geocoding searches are restricted to Greece and an Athens-area boundary. Results are checked against supported coordinates and available Greek/English country and administrative labels, then ranked to prefer relevant neighbourhood/locality features over individual buildings or businesses. Suggested areas accept English or Greek names and can resolve from suburb, quarter, district, locality, or administrative fields.
- **Nearby places:** after group review, Geoapify Places searches a 2 km radius around the selected Geoapify coordinates, requests up to 25 real place features, and uses catering, culture, tourism, commercial, leisure, and sport categories. Names, categories, coordinates and available addresses come from the API response; unnamed or irrelevant features are omitted.
- **Map:** Leaflet displays OpenStreetMap tiles, actual returned markers, popups and OpenStreetMap attribution. A popup links to the business website when the API provides one, otherwise to its mapped coordinates.
- **Recommendations:** each participant's category interests, broad category suitability for mood/time, and proximity contribute to ranking. A budget match changes ranking only when the listing includes an explicit price/fee; time suitability is estimated from category and an exact activity duration is not inferred. Geoapify/its source data may include descriptions, opening hours, prices, ratings, review counts, and an explicitly tagged image URL. The app displays only supplied values and does not fabricate ratings, prices, opening hours, descriptions, or photos; ratings and photos are shown only when the listing supplies them.
- **Failures:** missing/invalid keys, rate limits, network errors, invalid locations and a successful empty response are presented distinctly. Failed API calls never use sample businesses.

### Test the location and recommendation flow

1. Configure `VITE_GEOAPIFY_API_KEY` as above, then run `npm run dev`.
2. Create a group and enter each participant's preferences on the same device.
3. Search or choose a suggested Athens area (Pangrati, Syntagma, Kolonaki, Koukaki, Exarchia, Gazi, Monastiraki, Galatsi, Marousi or Nea Smyrni), then select a returned Geoapify location.
4. Review the group and select **Find our perfect plan**. Confirm that real Geoapify results are shown on the Leaflet map with OpenStreetMap tiles and attribution.
5. To build for production, run `npm run build`; automated tests run with `npm test`. Automated API tests cover all ten suggested areas, Greek and English manual searches, locality ranking, selection coordinates, and the downstream recommendation request. Live business-data verification requires a valid Geoapify API key.

### Project structure

- `src/App.tsx` contains the screen flow and reusable UI components.
- `src/geoapify.ts` handles Athens geocoding, nearby places, validation, optional listing details and preference ranking.
- `src/openStreetMap.ts` contains the legacy Overpass implementation; the current recommendation flow uses Geoapify.
- `src/data.ts` contains the preference and place-category choices.
- `src/i18n.ts` contains English/Greek UI strings.
- `src/styles.css` contains the responsive visual system, location UI, results cards, and Leaflet map styles.
- `public/images` and `public/fonts` contain the bundled visual assets.
