# Roadmap

**Decisions so far**
- Build fresh, borrowing ideas from other open-source apps.
- Free only for now: no Apple $99 account, no Xcode.
- Users bring their own AI key first; an optional hosted mode comes later.

**Stack**
- React Native + **Expo SDK 58**, tested in the free **Expo Go** app. The App Store's Expo Go now supports the latest SDK; the earlier "stuck on SDK 54" note in the research is out of date.
- On-device SQLite.
- Bundled USDA nutrition data.
- A provider-neutral AI layer: Gemini by default, with Claude and OpenAI as options.

## Phase 0: Research and setup ✅
- [x] Research saved in `research/`
- [x] Node.js 26 LTS installed via nvm (no admin rights needed)
- [x] Expo project created in `app/` (SDK 58)
- [ ] **You:** open the app on your iPhone in Expo Go (see `docs/SETUP.md`)

## Phase 1: Core app (MVP) ✅ built, waiting on a real-phone test
- [x] Onboarding: one screen with units, sex, age, height, weight, activity and goal. It produces a calorie and macro plan using the Mifflin-St Jeor formula, with a safety floor.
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
- [x] Unit tests (71 in total after Phase 2–3):
  - [x] goal maths, nutrition totals and ranges;
  - [x] USDA matching on 26 common foods;
  - [x] reading and repairing the AI's output, follow-up answers;
  - [x] each provider's requests and errors, with faked network calls.

## Phase 2: More ways to log ✅ built, waiting on a real-phone test
- [x] Barcode scan via Open Food Facts (`expo-camera`, works in Expo Go). Portion picker: serving / 100 g / whole pack. You can type the number if the scan fails. Works **without an AI key**.
- [x] Nutrition-label photo, read by the AI. The label's printed numbers are used, with a servings picker. Offered automatically when a barcode isn't found.
- [x] "Describe your meal" text, done as part of Phase 1.
- [x] "Log again": one tap re-logs a recent meal with the same foods and portions. Works without an AI key.
- [ ] Favourite meals (pinned at the top)

## Phase 3: Habit and polish
- [x] Progress tab: weight log (kg or lb) with a trend chart and change since your first weigh-in
- [x] Streaks and days logged this week
- [x] Last 7 days of calories against your target (bar chart; tap a bar for the exact number)
- [ ] Water tracking
- [ ] **Original name**, app icon, splash and colours

## Web version ✅ (free way to share, no Apple account)
- [x] Same code runs in the browser, published to GitHub Pages: https://armaanmalhotra.github.io/calories-from-photo/
- [x] "Add to Home Screen" support (icon, full-screen)
- [x] Web-only replacements: browser storage, browser pop-ups, a web tab bar, the browser opt-in header for Claude
- [x] Checked in headless Chrome: welcome form, Today, barcode lookup (live Open Food Facts), Progress charts, Settings; data survives a reload
- [ ] Not yet tried on a real iPhone in Safari, especially camera barcode scanning (typing the number always works)
- [ ] Data export/backup, because browser storage can be cleared

## Free built-in AI ✅ (no key needed)
- [x] Small server (`worker/`, Cloudflare Workers free plan) holds the shared Groq key; the app never sees it
- [x] Only the app's own jobs (meal, label) are allowed, from the app's website or the iPhone app
- [x] Daily limits: per device, per internet connection, and in total; failed scans aren't counted
- [x] "Use my own key" stays in Settings for unlimited scans
- [ ] Compare Groq's Qwen model against Gemini on real meals (accuracy)
- [ ] Groq's free plan is small (about 100 requests a day in total, at the time of writing) — upgrade or switch providers if the app gets popular

## Phase 4: Open-source release
- [ ] Pick the name; add README screenshots
- [x] MIT LICENSE, draft `PRIVACY.md`
- [ ] Accuracy test set: about 20 weighed meals, photographed, plus a script that compares providers and models

## Later (needs the $99 Apple account, or Xcode after freeing disk space and updating macOS)
- [ ] Apple Health sync, home-screen widgets, TestFlight
- [ ] Optional hosted mode: a server holds the key; login, rate limits, account deletion
- [ ] App Store submission

## Known limitations
- Portion size from a single photo is the hardest problem in this category. Every app, including Cal AI, misses by 20–40%, usually too low. The follow-up questions, ranges and easy editing are how we handle it.
- USDA SR Legacy data dates from 2018 and has few branded or restaurant items. Open Food Facts barcode lookup fills the packaged-food gap, but it's community data, so check it against the pack.
- The new screens (barcode, label, log again, Progress) have passed type-checks, lint and unit tests, and the iOS bundle builds. They haven't been tried on a phone yet, and the charts haven't been looked at on a real screen.
- **The AI calls haven't yet been tested with a real key.** The request formats follow each provider's December 2026 docs and are covered by tests with faked network calls. The **Test** button in Settings confirms everything works end-to-end.
