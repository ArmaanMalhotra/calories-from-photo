# Existing Clones, Vibecoding Attempts and Open-Source Prior Art

*Research compiled December 2026. Star counts and dates are as of 2026-12-19.*

**Headline:** **Fud AI** is already a mature, MIT-licensed open-source Cal AI alternative on the App Store and Google Play. We're building our own simpler app and borrowing ideas from it.

## 1. Open-source repos, ranked by usefulness

| # | Repo | Stars / last push | License | Stack | AI | Backend | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | [apoorvdarshan/fud-ai](https://github.com/apoorvdarshan/fud-ai) | 605 / 2026-12-19 | MIT | SwiftUI (iOS) + Kotlin (Android) | Your own key, ~15 providers (Gemini, OpenAI, Anthropic, Groq, Ollama…) + Apple Intelligence | None (local-first) | Production quality, 3,600+ commits. Photo, barcode (Open Food Facts), voice, HealthKit, widgets, Watch. Large. |
| 2 | [Blueturboguy07/nut-ai](https://github.com/Blueturboguy07/nut-ai) | 58 / 2026-12-11 | AGPL-3.0 + App Store exception | Expo | Your own key (Anthropic, OpenAI, Google) | None (SQLite, bundled USDA) | Alpha but well designed. **The AI only names the parts; a fixed engine computes the numbers and shows an uncertainty range.** "Fix Result" flow, barcode and label scanning. |
| 3 | [codewithmuh/calsnap](https://github.com/codewithmuh/calsnap) | 0 / 2026-10-26 | MIT | SwiftUI + Django | Claude vision | Django | Built with Claude Code on a livestream. Small and readable. |
| 4 | [pushpendra996/apps-click-cal-ai-ios](https://github.com/pushpendra996/apps-click-cal-ai-ios) | 25 / 2025-05 | MIT | SwiftUI | OpenAI | Local | Built with Cursor. Clean but abandoned; API key lives in the app (insecure). |
| 5 | [junaidjamel/cal_scanner](https://github.com/junaidjamel/cal_scanner) | 172 / 2026-05 | MIT per README (no file) | Flutter | Grok | Unclear | Polished onboarding copied from Cal AI. Inactive. |
| 6 | [ignoxx/caloriemate](https://github.com/ignoxx/caloriemate) | 44 / 2026-06 | None | TS + Docker | OpenRouter/Ollama | Self-hosted | Recognises meals you've logged before. No license, so we can't reuse its code. |
| 7 | [VaggelisKa/caloryn](https://github.com/VaggelisKa/caloryn) | 4 / 2026-11 | Apache-2.0 | SwiftUI + SwiftData | No AI | Open Food Facts | Good model for goals, BMR, widgets, barcode. |
| 8 | [vlk34/kalai](https://github.com/vlk34/kalai) | 3 / 2026-10 | None | Expo | Gemini | Supabase + Flask | Full-stack example. |
| 9 | [satishydv/ai-calorie-tracker](https://github.com/satishydv/ai-calorie-tracker) | 0 / 2026-10 | MIT | Expo | OpenAI/Claude | Clerk + Neon | Demo-grade. |
| 10 | [petephan/CalTracker](https://github.com/petephan/CalTracker) | 0 / 2026-09 | MIT | Expo | Claude | Small server | Demo-grade. |
| 11 | [Appllama/zest-kcal-tracker](https://github.com/Appllama/zest-kcal-tracker) | 24 / 2026-10 | MIT | Expo, iOS 26 "liquid glass" look | None | None | Nice UI to borrow. |
| 12 | [qwepablo12/EatWise1](https://github.com/qwepablo12/EatWise1) | 20 / 2026-11 | None | Expo | Gemini 2.5 Flash | — | No license. |
| 13 | [chetan3854/cal-ai-clone](https://github.com/chetan3854/cal-ai-clone) | 17 / 2025-09 | MIT | Lovable web | — | — | Demo. Links a [Figma breakdown of Cal AI's onboarding](https://www.figma.com/board/tTQaByecKYnFWcSIEKXgU2/Cal-AI-s-Onboarding---Broken-down--Community-?node-id=2-144). |
| 14 | [pelineceburgun/AI-Calorie-Tracker](https://github.com/pelineceburgun/AI-Calorie-Tracker) | 1 / 2026-03 | None | Expo (Rork) | — | — | Shows what Rork produces. |

Skip `slimeglitch/gryffin-calorai-ventus`. It has 114 stars but looks like SEO spam.

## 2. Vibecoding attempts

- **Cal Buddy** ([MissumAI](https://missumai.com/p/cal-buddy)): a Hebrew-language clone by an ex-marketer, not a developer.
  - Built with Cursor, then Claude; working in about 2 weeks.
  - Claims about $81K revenue in Apr 2026 (unverified).
  - Growth came from revenue-share deals with influencers.
- **CalSnap tutorial** ([Substack](https://movez.substack.com/p/how-to-vibe-code-your-first-app-with)): 7 stages, building a web app with Next.js, Supabase, Stripe and Claude Vision in "a weekend". The hard parts it names:
  - distribution, which it calls 60% of the work;
  - wrong estimates, handled with editable results;
  - API costs from free users, handled with a cap of 5 scans a day (about $1 a month per heavy user);
  - retention, which needs streaks and reminders.
- **Videos:**
  - [I Vibe Coded a $50M Calorie Tracker App in Just 2 Hours](https://www.youtube.com/watch?v=Fyt7hP-aVVA)
  - [I used AI To Clone a $1 Million Calorie Tracking App](https://www.youtube.com/watch?v=zgeYYd38muw)
  - [How To Vibe Code a Calorie Counter App](https://www.youtube.com/watch?v=b_KY7K3yvAc)
  - [Lovable, in 20 minutes](https://lovable.dev/video/i-built-a-calorie-tracking-app-with-chatgpt-lovable-in-under-20-minutes-no-code-no-dev-skills)
- **Munchwise** ([dev.to](https://dev.to/asheeshh/creating-a-full-stack-ai-based-calorienutrition-tracker-in-just-8-hrs-using-supabase-lovable-10g6)): built with Lovable and Supabase in 8 hours.
- **Reddit:** no first-hand accounts of App Store approval for a clone found.

## 3. Templates and AI app builders

- **Vibecode "Cal AI Clone" template** ([link](https://www.vibecodeapp.com/templates/cal-ai)):
  - SwiftUI + SwiftData; a backend route sends the photo to an OpenAI model and returns calories, macros and a health score.
  - Has a "Fix Results" flow and a Mifflin-St Jeor onboarding quiz.
  - **The best feature checklist available.**
- **RapidNative AI Calorie Tracker** ([link](https://www.rapidnative.com/templates/ai-calorie-tracker)): Expo + Supabase. Barcode scanning is simulated. Exporting the code costs $20 a month.
- **Rork:** builds Expo apps, from $25 a month.
- **Gumroad and CodeCanyon:** generic Expo boilerplates only.

## 4. Established open-source nutrition apps

- [OpenNutriTracker](https://github.com/simonoppowa/OpenNutriTracker): 3,254 stars, Flutter, GPL-3.0, on the app stores.
- [Open Food Facts smooth-app](https://github.com/openfoodfacts/smooth-app): 1,483 stars, Apache-2.0.
- [waistline](https://github.com/davidhealey/waistline): Android only.
- [openNutrition](https://github.com/DuarteSantos8/openNutrition): AGPL, 13,600 foods built in.
- [musclog](https://github.com/blopa/musclog-app): GPL.
- [bissbilanz](https://github.com/OrellBuehler/bissbilanz): reads nutrition labels on the device.

## Lessons we're applying

1. **Study Fud AI** for its feature set and bring-your-own-key design (MIT, so borrowing ideas is fine).
2. **Use Nut AI's accuracy idea:** the AI lists the parts, a fixed engine plus USDA does the maths, and the app shows ranges and a fix-it box. We'll implement it ourselves rather than copy the AGPL code.
3. **Keep it small,** like CalSnap, and use the Vibecode template's feature list as our spec.
4. **Avoid Cal AI's mistakes:** no exposed database, Apple in-app purchase for any payments, and no "Cal AI" name or logo.
