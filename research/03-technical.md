# Technical Architecture and Bottlenecks

*Research as of 19 Dec 2026. Prices are list prices and change often. AI models changed a lot in 2026: GPT-5 mini and nano shut down on 11 Dec 2026, and Gemini Flash prices double on 1 Jan 2027.*

## 1. Food recognition: which AI model

**Accuracy evidence**
- **2026 bioRxiv preprint, ten approaches, 3,229 Nutrition5k photos:**
  - **Gemini 3.0 Flash** was best (CCC 0.767, mean absolute error 80.7 kcal).
  - **GPT-5 Mini** scored 0.760, but returned unreadable output on 213 images because enforced JSON wasn't used.
  - **Gemini 3.1 Flash-Lite** scored 0.754 at about $0.59 per 1,000 images. **GPT-4o** scored 0.752 at $2.00 per 1,000.
  - **Claude Haiku 4.5** was weakest at naming the ingredients (overlap 0.386).
  - Percentage error across models was 39.8%–120%.
  - **Best prompt: ask for the visible portion**, not a standard serving. This raised within-25%-of-true accuracy from 30.8% to 42%. A second "check your answer" pass didn't help.
  - [bioRxiv](https://www.biorxiv.org/content/10.64898/2026.07.26.740845v1.full), [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC13483877/)
- **2025 study, 52 photos:** GPT-4o and Claude 3.5 Sonnet missed by about 36% on average; Gemini 1.5 Pro by 64%. All underestimated large portions, and macro errors ran 42–73%. [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282)
- **NIH test of real apps (Jul 2026, 102 meals):** all apps underestimated, by about 250–345 kcal and about 30 g of fat per meal. [EurekAlert](https://www.eurekalert.org/news-releases/1136415)

**Current models and prices (per million tokens, input / output)**

| Provider | Cheap | Mid |
|---|---|---|
| Gemini | 3.1 Flash-Lite: $0.25 / $1.50 | 3.8 Flash: $0.75 / $3.75, rising to $1.50 / $7.50 on 1 Jan 2027 |
| Claude | Haiku 5.5: $0.10 / $0.50 | Sonnet 5.5: $2 / $10 |
| OpenAI | GPT-6 Luna: $0.10 / $0.50 | GPT-6.1 Terra: $1 / $5 |

- Gemini has a free tier, but Google may use free-tier data.
- Claude: a 1000×1000 image is about 1,300 tokens.
- All three support enforced JSON: Claude `output_config.format`, OpenAI Structured Outputs, Gemini response schema.
- No study has tested Haiku 5.5 or GPT-6 Luna on food photos yet.

**Specialised food APIs**
- Passio: about 20–30k tokens per image, $25–3,000 a month.
- LogMeal: 20 images per user per day.
- Calorie Mama: price not public.
- Edamam Vision: $0.015 per call; no caching allowed.
- FatSecret: image recognition is a paid add-on.
- Nutritionix: $499+ a month.

**Verdict: the general AI models are now as good or better and much cheaper. Skip the specialised APIs.**

## 2. Portion size (the hardest problem)

- A single photo can't show depth; you can't tell a bowl's depth from above. Large portions and hidden fat get underestimated (1 tbsp of oil is about 120 kcal).
- **LiDAR and depth:**
  - The iPhone X depth study reached 12.7% error, but with controlled plates and foods chosen from a list. [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC7142738/)
  - LiDAR is designed for 1–5 m, not food 30 cm away, and only Pro iPhones have it. [arXiv](https://arxiv.org/html/2602.05078v1)
- **Reference objects** (a coin or card) work but add effort for the user.
- **Version 1 approach:**
  1. Use the "visible portion" prompt.
  2. Ask for grams before calories.
  3. Return confidence and assumptions.
  4. Ask 1–2 follow-up questions, e.g. "Cooked in oil?" or "Ate it all?"
  5. Add portion sliders.
  6. Learn each user's corrections over time.

## 3. Nutrition databases

- **USDA FoodData Central:** public domain (CC0) with a free key, about 1,000 requests per hour. **The whole dataset can be bundled in the app as SQLite.** [Guide](https://fdc.nal.usda.gov/api-guide/)
- **Open Food Facts:** free barcode lookups, 15 reads per minute.
  - ODbL licence: attribution required, and shared combined databases must stay open.
  - Requires a custom User-Agent. [API](https://openfoodfacts.github.io/openfoodfacts-server/api/)
- **Edamam** ($14+ a month, no caching) and **Nutritionix** ($499+) don't suit us. FatSecret's Premier Free plan is a possibility.
- **Hybrid approach:**
  1. The AI identifies items and estimates grams.
  2. The app looks up nutrients per 100 g in USDA, or in Open Food Facts for packaged food.
  3. The AI's own estimate is the fallback for mixed or restaurant dishes.

  DietAI24, which grounds the AI in a USDA database, reports 63% lower error on mixed dishes. [Nature](https://www.nature.com/articles/s43856-025-01159-0)

## 4. Barcodes and nutrition labels

- **Barcodes:** `expo-camera` reads EAN-13/8 and UPC-A/E, using Apple's VisionKit scanner on iOS 16+. Watch out: Apple reports UPC-A as EAN-13 with a leading 0.
- **Nutrition labels:** send the photo to the same AI with a label-reading JSON format.
- iOS 27 Foundation Models (on-device AI with images, Apple Intelligence devices only) is a possible offline option later.

## 5. App stack

- **Chosen: React Native + Expo.**
  - AI coding tools write it most reliably.
  - Test free in Expo Go; cloud builds via EAS; Android almost for free.
  - Widgets are stable since SDK 56.
  - HealthKit needs a third-party library and a development build.
  - Risk: AI tools sometimes invent props for newer Expo UI.
  - [Expo](https://expo.dev/articles/choosing-a-mobile-stack/which-mobile-stack-for-ai-coding-agents)
- **SwiftUI:** best native access, but it needs Xcode, and code-signing errors are hard for beginners.
- **Flutter:** no advantage here.

## 6. Backend

- **Option A (default): bring your own key, no server.** SQLite on the device, the key in the Keychain via `expo-secure-store`. Zero cost, strong privacy.
- **Option B (hosted, later):**
  - **Firebase AI Logic + App Check**: the key stays on the server, and App Check is enforced since Nov 2026. [Docs](https://firebase.google.com/docs/ai-logic/app-check)
  - Or a **Supabase Edge Function** with login and rate limits; free up to 500k calls, then $2 per million. [Pricing](https://supabase.com/docs/guides/functions/pricing)
- **Never ship a provider key inside the app.** A 2026 study found **282 of 444** AI iOS apps leaking usable AI credentials. [arXiv](https://arxiv.org/html/2606.12212v3)

## 7. Subscriptions (only if wanted)

- RevenueCat: free up to $2,500 a month in revenue, then 1%.
- Or StoreKit 2 directly.
- Apple's cut: 15% under the Small Business Program, 30% otherwise.

## 8. Bottlenecks (ranked)

1. **Portion and hidden-calorie accuracy.** A physical limit; expect 25–40% error and systematic underestimation of fat. Design around it.
2. **Who pays for AI calls, and preventing abuse.**
3. **Models and prices keep changing.** Keep the AI layer provider-neutral and keep a test set.
4. **App Store review and privacy.** AI-sharing consent, a privacy policy, no medical claims.
5. **Matching AI food names to USDA entries.** Regional foods are poorly covered.
6. **Native features in Expo.** HealthKit and widgets need development builds.
7. **Beginner build debugging.** Signing and EAS errors.
8. **Wellbeing.** Eating-disorder concerns; the app needs disclaimers.

## Cost per 1,000 food scans

Assumes about 1,300–1,800 input tokens and about 400 output tokens per scan, with no "thinking".

| Model | Cost per 1,000 scans |
|---|---|
| Gemini 3.1 Flash-Lite (default) | ~$0.60–1.00 |
| Claude Haiku 5.5 | ~$0.40 |
| GPT-6 Luna | ~$0.40 |
| Gemini 3.8 Flash | ~$2.70 now, ~$5.40 from Jan 2027 |
| Claude Sonnet 5.5 | ~$7.60 |

Even 30,000 scans a month on Flash-Lite would cost under $30.
