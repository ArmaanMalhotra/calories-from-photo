# Calories from Photo

A food log for iPhone and the web. A vision model suggests the ingredients and portions in a meal. The app matches them against 7,793 USDA foods, shows a range and lets you edit each estimate before saving.

**[Build a sample breakfast](https://armaanmalhotra.github.io/calories-from-photo/sample.html)** · [Open the tracker](https://armaanmalhotra.github.io/calories-from-photo/) · [Privacy](PRIVACY.md)

## Try it without a key

Double the almonds in the sample bowl from 25 g to 50 g. Reset, then double the blueberries. The sliders use the [same calculation code](app/src/lib/nutrition.ts) and food records as the app. This is a portion editor with prepared ingredients. It skips photo recognition and stores no meals.

## Log your own meals

- **No key needed:** photograph a meal, search foods, type “2 eggs and toast”, scan a barcode, or repeat an earlier meal.
- On the website, photos are recognised inside your browser and never uploaded. The app suggests the main food; you confirm it and set the amount, because a photo can’t show weight.
- For a full ingredient breakdown, you can add your own Gemini, Claude or OpenAI key in **Settings**. Photos then go to that provider.
- The browser keeps the log and saved keys in local storage. On iPhone the native app uses SQLite for meals and the Keychain for keys. Clearing site data erases the log.

This is an early release. The web version runs on GitHub Pages. Physical-device testing is still pending. The project is independent of other calorie-tracking products.

## Run it yourself (developers)
The same code runs as an iPhone app through Expo Go and as the website above. Web-only differences live in files ending in `.web.ts` / `.web.tsx`, next to the iPhone versions:
- browser storage instead of SQLite;
- localStorage instead of the Keychain;
- browser pop-ups;
- a web tab bar.

See **[docs/SETUP.md](docs/SETUP.md)** for the iPhone route. In short: install **Expo Go**, double-click **`Start App.command`**, and scan the QR code.

For developers:
```bash
cd app
npm install
npm run recogniser  # download the photo recogniser for the website (58 MB, once)
npx expo start      # dev server (scan the QR code with Expo Go)
npm test            # unit tests
npm run typecheck   # TypeScript
npx expo lint       # lint
npx expo start --web   # run the website locally
```
Run `node scripts/build-sample.mjs` from `app/` after changing the nutrition functions or USDA data. Commit the refreshed `public/sample-data.js` with the change. GitHub Pages rebuilds when files under `app/` change on `main`.

## Folder guide
| Path | What's inside |
|---|---|
| `research/` | Background research. Start with [`research/SUMMARY.md`](research/SUMMARY.md) |
| `docs/ROADMAP.md` | What's built and what's next |
| `docs/SETUP.md` | Device setup and troubleshooting |
| `app/src/app/` | Screens: Today, Progress, Settings, onboarding, scan, barcode, nutrition label, meal detail |
| `app/src/lib/ai/` | Prompt, JSON schema, provider adapters (Gemini / Claude / OpenAI, plus an optional hosted server), scan pipeline |
| `worker/` | Optional hosted AI server (Cloudflare Worker). Built and tested, not deployed, so the app hides it. See [`worker/README.md`](worker/README.md) |
| `app/src/lib/usda.ts` | Offline food search over the bundled USDA data |
| `app/src/lib/goals.ts` | Calorie and macro target maths (Mifflin-St Jeor) |
| `app/src/lib/openfoodfacts.ts` | Barcode lookup (only the barcode number is sent) |
| `app/src/lib/db.ts` | On-device SQLite database (meals, weights, streaks) |
| `app/scripts/build-usda.py` | Regenerates `app/src/data/usda-foods.json` from the USDA download |

## How a scan works
1. The photo is resized to 1024 px and sent with a JSON schema to your chosen AI.
2. The AI returns each food with estimated **grams**, confidence, USDA-style search words, its own per-100 g fallback values, and up to 2 follow-up questions.
3. Each food is matched to the USDA database. A confident match supplies the nutrients; otherwise the AI's estimate is used.
4. Your answers to the follow-ups add hidden fats, scale portions, or remove items.
5. You review, edit and save. The log is stored locally on that device.

## Disclaimer
Calorie and nutrient figures are AI estimates, not medical advice. Check with a doctor or registered dietitian before making significant dietary changes.

## Data credits
- Nutrition data and household portions: USDA FoodData Central, FNDDS 2021–2023 and SR Legacy (public domain)
- Photo recognition: [SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-224) by Google (Apache-2.0), run with [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT)
- Barcode data: Open Food Facts (ODbL)
