# Plan-B

Plan B helps groups of 1–4 friends find an outing in Athens based on their shared interests, mood, budget, available time, occasion, and preferred area. The app supports English and Greek, with multiple people entering preferences on one shared device.

## Athens planning app

This React + TypeScript application supports groups of 1–4 friends planning together on one shared device. Create a group and choose an occasion, select an Athens area from the dataset, then pass the device from person to person to enter a budget choice and optional maximum, available time, mood, and activity preferences. Review or edit answers and browse real business listings. The dataset contains 523 curated listings across 33 areas.

The real-business directory is `src/businessListings.json`, converted from the `Καταχωρίσεις` sheet of `data/Plan_B_Athens_Starter_Dataset.xlsx`. The synthetic interactions in `data/Plan_B_Synthetic_KNN_Dataset_10000.csv` train a K-NN interest estimator; they are not displayed as venues. `scripts/train-knn.py` uses one-hot-equivalent categorical distances, min-max scales numeric inputs, excludes out-of-area training interactions, and writes the compact processed model to `src/knnModel.json`. User/scenario IDs, candidate names, candidate details, candidate-area labels, and target labels are not included in the feature vectors. Training and validation are split by user ID; the production model is fit on all eligible training rows. Run `python3 scripts/train-knn.py` to regenerate the artifact.

At recommendation time, only actual workbook listings in the selected area and selected activity categories are eligible. The model estimates interest for each eligible listing and the app displays up to five highest-scoring results. Group budget and available time are model inputs, but the business workbook has no prices, opening hours, or durations, so they cannot reliably exclude individual venues. The synthetic training file contains no group-size-1 examples; predictions for a one-person group are therefore an extrapolation. These are synthetic-model estimates, not measured customer preferences. The workbook notes listings may require verification for current operation and exact area assignment. The app does not request device location or call external location APIs.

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
6. Browse the K-NN-ranked real listings, expand dataset details, filter by category, or save listings to the shortlist.

Automated tests run with `npm test`; the production build runs with `npm run build`.

## Project structure

- `src/App.tsx` contains the screen flow and reusable UI components.
- `src/businessListings.json` contains the converted business listings from the workbook.
- `src/recommendations.ts` applies the matching preprocessor, estimates interest with the trained K-NN artifact, and returns real area/category-filtered listings.
- `src/knnModel.json` contains the preprocessed training vectors, labels, feature schema, and selected neighbor count.
- `scripts/train-knn.py` performs grouped validation, selects K, and regenerates the K-NN artifact.
- `src/data.ts` contains the preference and activity-category choices.
- `src/i18n.ts` contains English/Greek UI strings.
- `src/styles.css` contains the responsive visual system and screen styles.
- `public/fonts` contains the bundled visual assets.
