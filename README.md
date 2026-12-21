# Calories from Photo

An open-source, privacy-first AI calorie tracker for iPhone. Snap a photo of your meal and get calories and macros.

> **Status: early alpha.** The app is built and unit-tested, and the website version has been checked in a browser. It hasn't had much real-world use yet, so expect rough edges.
>
> This project is independent and not affiliated with Cal AI, MyFitnessPal or any other calorie-tracking app. Product names in `research/` are used only to describe the market.

## Try it: no download needed 📱
**Open https://armaanmalhotra.github.io/calories-from-photo/ on your phone.**

To make it feel like a normal app:
- **iPhone (Safari):** tap the **Share** button, then **Add to Home Screen**.
- **Android (Chrome):** tap **⋮**, then **Add to Home screen** (or **Install app**).

Everything works straight away, including photo estimates: the app comes with a **free built-in AI** (no key or sign-up), limited to about 10 scans per person per day. For unlimited scans, add your own free Google Gemini key in **Settings** ([get one here](https://aistudio.google.com/apikey)).

Your food log stays in your browser on that device; there's no account. Add the app to your Home Screen: Safari can clear data for websites you haven't opened in a while, but not for Home Screen apps. Scanning barcodes with the camera depends on the browser; if it doesn't scan, type the number under the barcode instead.

## How it's different
- **Your data stays on your phone.** No accounts and no cloud database.
- **Free to start, or bring your own AI key:** a free built-in AI (Groq, daily limit), or your own Gemini (free tier), Claude or OpenAI key. Scans cost fractions of a cent.
- **More honest accuracy:**
  - The AI breaks the meal into foods and estimates grams.
  - The bundled **USDA nutrition database** (7,793 foods, works offline) supplies the nutrients.
  - Quick follow-up questions catch hidden oil and portion size.
  - Results show a **range**, not a falsely precise number, and every gram is editable.
- **More ways to log:** scan a **barcode** (Open Food Facts), photograph a **nutrition label**, describe the meal in words, or **log again** a recent meal with one tap.
- **Progress tab:** streak, last 7 days against your target, and a weight trend chart.
- **Open source** under the MIT licence.

## Run it yourself (developers)
The same code runs as an iPhone app (through Expo Go, and later the App Store) and as the website above. Web-only differences live in files ending in `.web.ts` / `.web.tsx`, next to the iPhone versions:
- browser storage instead of SQLite;
- localStorage instead of the Keychain;
- browser pop-ups;
- a web tab bar.

See **[docs/SETUP.md](docs/SETUP.md)** for the iPhone route. In short: install **Expo Go**, double-click **`Start App.command`**, and scan the QR code.

For developers:
```bash
cd app
npm install
npx expo start      # dev server (scan the QR code with Expo Go)
npm test            # unit tests
npm run typecheck   # TypeScript
npx expo lint       # lint
npx expo start --web   # run the website locally
```
The website is rebuilt and published automatically by `.github/workflows/deploy-web.yml` whenever `main` changes.

## Folder guide
| Path | What's inside |
|---|---|
| `research/` | Background research. Start with [`research/SUMMARY.md`](research/SUMMARY.md) |
| `docs/ROADMAP.md` | What's built and what's next |
| `docs/SETUP.md` | The few things you need to do yourself |
| `app/src/app/` | Screens: Today, Progress, Settings, onboarding, scan, barcode, nutrition label, meal detail |
| `app/src/lib/ai/` | Prompt, JSON schema, provider adapters (free / Gemini / Claude / OpenAI), scan pipeline |
| `worker/` | The free AI server (Cloudflare Worker) that holds the shared Groq key. See [`worker/README.md`](worker/README.md) |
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
5. You review, edit and save. Everything is stored in SQLite on the phone.

## Disclaimer
Calorie and nutrient figures are AI estimates, not medical advice. Check with a doctor or registered dietitian before making significant dietary changes.

## Data credits
- Nutrition data: USDA FoodData Central, SR Legacy (public domain)
- Barcode data: Open Food Facts (ODbL)
