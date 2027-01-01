# Roadmap

The web and iPhone clients share a React Native project (Expo SDK 58), a bundled USDA database and adapters for Gemini, Claude and OpenAI.

## December 2026: usable from the link alone ✅ live on the website
- [x] Photos recognised in the browser with no key and no upload ([measured accuracy](ACCURACY.md))
- [x] Confirm or swap the food in one tap, then set the amount
- [x] Search and typed descriptions work with no key ("2 eggs and toast")
- [x] Opens on Today; the daily target is optional and comes after the first meal
- [x] Example photos for a first try
- [x] Plate, bowl and restaurant sizes ([where they come from](PORTIONS.md))
- [x] Smaller starting amounts for foods that share a plate, and "A little" as a size ([measured](ACCURACY.md#starting-amounts))
- [x] Save and restore the whole log; spreadsheets of meals and weight
- [x] Saved meals, own foods, recipes, quick add on Today, and last time's amounts
- [x] Packaged foods start from a real serving, not 100 g
- [x] Water, exercise, fibre, sugar and sodium, off until wanted
- [x] Works offline and installs like an app; phones are asked before the recogniser downloads
- [x] Other foods on the plate offered to add with a tap ([measured on mixed plates](ACCURACY.md#mixed-plates))
- [x] Typed meals read short forms, mixed drinks, subs and "instead of"
- [x] Typed meals count a dish once, know whole and half pizzas, and ask when the size matters ([measured](ACCURACY.md#typed-meals))
- [x] Nutrition labels read on the device and checked before saving ([measured](ACCURACY.md#nutrition-labels))
- [x] A weekly summary, and a picture of a day or week to share
- [x] Our own icon
- [x] Browser tests in Chromium and WebKit on every change
- [ ] Try it on a physical phone ([five-minute test](PHONE_TEST.md))

## Next
- [ ] Built-in recognition in the iPhone app
- [ ] Better starting amounts: on weighed plates they are [the biggest source of error](ACCURACY.md#calories-on-weighed-plates)
- [ ] Say a meal out loud, and check the target against your own results. Both are built on the `voice` branch and wait for a try with real speech and real logs
- [ ] Paste a recipe as text
- [ ] More vitamins and minerals

Left out on purpose: a fasting timer, which encourages eating less without a reason to, and anything that needs an account, such as groups and leaderboards.

## Foundation

- [x] Bundle USDA data for local matching.
- [x] Publish the web version and a sample portion editor.
- [ ] Verify the native flows on a physical iPhone using the [setup guide](SETUP.md).

## Phase 1: Core app (MVP) ✅ built, waiting on a real-phone test
- [x] Daily target: five short steps. It produces a calorie and macro plan using the Mifflin-St Jeor formula, with a safety floor.
- [x] Today screen:
  - [x] calorie ring, macro bars, meal list with photos;
  - [x] "likely range" of calories;
  - [x] browse previous days.
- [x] Scan:
  1. Take or choose a photo, or just describe the meal.
  2. Add an optional note ("cooked in butter").
  3. The AI lists each food and its grams.
  4. The bundled USDA database (7,793 foods) supplies the nutrients.
  5. 0–2 follow-up questions.
  6. An editable result: grams ±, fix the match, remove or add foods.
  7. Save.
- [x] Edit or delete saved meals.
- [x] Settings:
  - [x] choose Gemini, Claude or OpenAI and the model;
  - [x] paste a key (stored in the iPhone Keychain);
  - [x] **Test** button;
  - [x] edit goals;
  - [x] delete all data.
- [x] One-time AI consent screen (Apple guideline 5.1.2(i)); consent can be withdrawn.
- [x] "Estimates, not medical advice" disclaimers.
- [x] Unit tests:
  - [x] goal maths, nutrition totals and ranges;
  - [x] USDA matching on 26 common foods;
  - [x] reading and repairing the AI's output, follow-up answers;
  - [x] each provider's requests and errors, with faked network calls.

## Phase 2: More ways to log ✅ built, waiting on a real-phone test
- [x] Barcode scan via Open Food Facts (`expo-camera`, works in Expo Go). Portion picker: serving / 100 g / whole pack. You can type the number if the scan fails. Works **without an AI key**.
- [x] Nutrition-label photo, read by the AI. The label's printed numbers are used, with a servings picker. Offered automatically when a barcode isn't found.
- [x] "Describe your meal" text, done as part of Phase 1.
- [x] "Log again": one tap re-logs a recent meal with the same foods and portions. Works without an AI key.

## Phase 3: Habit and polish
- [x] Progress tab: weight log (kg or lb) with a trend chart and change since your first weigh-in
- [x] Streaks and days logged this week
- [x] Last 7 days of calories against your target (bar chart; tap a bar for the exact number)
- [x] Our own app icon, splash and colours
- [ ] An original name

## Web version ✅ (free way to share, no Apple account)
- [x] Same code runs in the browser, published to GitHub Pages: https://armaanmalhotra.github.io/calories-from-photo/
- [x] "Add to Home Screen" support (icon, full-screen)
- [x] Web-only replacements: browser storage, browser pop-ups, a web tab bar, the browser opt-in header for Claude
- [x] Checked in headless Chrome: welcome form, Today, barcode lookup (live Open Food Facts), Progress charts, Settings; data survives a reload
- [ ] Not yet tried on a real iPhone in Safari, especially camera barcode scanning (typing the number always works)

## Free hosted AI: built, not deployed
The app hides this option until a real server address is set in `app/src/lib/ai/hosted.ts`.
- [x] Small server (`worker/`, Cloudflare Workers free plan) holds the shared Groq key; the app never sees it
- [x] Only the app's own jobs (meal, label) are allowed, from the app's website or the iPhone app
- [x] Daily limits: per device, per internet connection, and in total; failed scans aren't counted
- [x] "Use my own key" stays in Settings for unlimited scans
- [ ] Compare Groq's Qwen model against Gemini on real meals (accuracy)
- [ ] Groq's free plan is small (about 100 requests a day in total, at the time of writing) — upgrade or switch providers if the app gets popular

## Phase 4: Open-source release
- [ ] Pick the name
- [x] README screenshots
- [x] MIT LICENSE, draft `PRIVACY.md`
- [x] Food recognition test set: 273 openly licensed photos
- [ ] Accuracy test set: about 20 weighed meals, photographed, plus a script that compares providers and models

## Later (needs the $99 Apple account, or Xcode after freeing disk space and updating macOS)
- [ ] Apple Health sync, home-screen widgets, TestFlight
- [ ] Optional hosted mode: a server holds the key; login, rate limits, account deletion
- [ ] App Store submission

## Known limitations
- Portion size from a single photo is the hardest problem in this category. On [weighed plates](ACCURACY.md#calories-on-weighed-plates) this app's starting amounts are typically 37% off, even with every food right. Asking how much there was, honest ranges and easy editing are how we handle it.
- USDA SR Legacy data dates from 2018 and has few branded or restaurant items. Open Food Facts barcode lookup fills the packaged-food gap, but it's community data, so check it against the pack.
- The new screens (barcode, label, log again, Progress) have passed type-checks, lint and unit tests, and the iOS bundle builds. They haven't been tried on a phone yet.
- **The AI calls haven't yet been tested with a real key.** The request formats follow each provider's December 2026 docs and are covered by tests with faked network calls. The **Test** button in Settings confirms everything works end-to-end.
