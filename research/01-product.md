# Cal AI: Product and Company Deep Dive

*Research compiled December 2026. Claims are marked **confirmed** or **unconfirmed/speculative** where it matters.*

There is no detailed technical write-up from the founders. Business, pricing, paywall and accuracy facts are well sourced; "how it was built" comes from fragments.

## 1. Company

- **Founders (confirmed):** Zach Yadegari (CEO) and Henry Langmack (CTO), coding-camp friends who were both 17 at the start. Blake Anderson (24) is also a co-founder and paid for early marketing. Jake Castillo later became COO and ran influencer marketing. Before Cal AI, Yadegari sold a gaming site (Totally Science) for $100K at 16. [TechCrunch, Mar 2025](https://techcrunch.com/2025/03/16/photo-calorie-app-cal-ai-downloaded-over-a-million-times-was-built-by-two-teenagers/), [CNBC](https://www.cnbc.com/make-it/2025/09/06/cal-ai-how-a-teenage-ceo-built-a-fast-growing-calorie-tracking-app.html)
- **Launch (confirmed):** May 2024, from Yadegari's parents' home in Roslyn, NY. The App Store seller is "Viral Development LLC".
- **Revenue and downloads (company/acquirer claims, not audited):**
  - First month $28K; second month $115K.
  - September 2025, from documents CNBC reviewed: about $1.4M gross profit a month, about $770K a month on marketing, 8.3M downloads, around 30 staff.
  - MyFitnessPal: 15M+ downloads and $30M+ yearly revenue. Yadegari: "broke $50m in ARR". [X](https://x.com/zach_yadegari/status/2028473704359874652)
- **Funding:** Essentially bootstrapped; no outside venture round found.
- **Acquisition (confirmed):** MyFitnessPal announced it on Mar 2, 2026; the deal closed Dec 2025 and the price wasn't disclosed. Cal AI stays a separate app and now uses MyFitnessPal's database: 20M foods, 68.5K brands, 380+ restaurant chains. MyFitnessPal's CEO said: *"Cal AI is for those preferring speed over accuracy."* [TechCrunch, Mar 2026](https://techcrunch.com/2026/03/02/myfitnesspal-has-acquired-cal-ai-the-viral-calorie-app-built-by-teens/)
- **Where the founders are now:** Yadegari left MyFitnessPal in June 2026 and raised $10M for Persona, an AI wristband. [TechCrunch, Oct 2026](https://techcrunch.com/2026/10/08/cal-ais-19-year-old-founder-just-raised-10m-for-his-new-ai-startup/)
- **Incidents:**
  - **Alleged data breach, Mar 2026 (credible, unconfirmed by the company):** about 3M users' height, weight, birth dates and meal logs. The attacker claimed an unprotected Firebase backend and 4-digit PIN logins. [Hackread](https://hackread.com/cal-ai-myfitnesspal-data-breach-3m-users/), [SC Media](https://www.scworld.com/brief/over-3m-allegedly-impacted-by-cal-ai-app-breach)
  - **App Store removal, Apr 2026 (confirmed):** Apple pulled the app because of:
    - a Stripe checkout that bypassed Apple's in-app purchase;
    - a paywall that showed the weekly price bigger than the amount actually billed;
    - a second offer shown to users who declined the first.

    It came back after fixes. [TechCrunch](https://techcrunch.com/2026/04/21/apples-cal-ai-crackdown-signals-its-still-policing-the-app-store/)

## 2. How it was built

- **AI (confirmed, vague):** It "uses models from Anthropic and OpenAI and RAG to improve accuracy." Yadegari: *"We have found that different models are better with different foods."* It was trained on "open source food calorie and image databases from sites like GitHub." It almost certainly doesn't use its own trained model (unconfirmed). Exact model versions aren't public.
- **Depth sensor (company claim):** [calai.app](https://www.calai.app/) says the phone's depth sensor "calculates food volume" on phones that have one. The method isn't described and nobody has checked the claim independently.
- **Backend:** Firebase is mentioned only in the breach claim (unconfirmed). A Jul 2025 job post asked for "Expert in Typescript, Node".
- **Payments and sign-in (confirmed):**
  - The paywall runs on Superwall, a paywall-testing service ([case study](https://superwall.com/case-studies/cal-ai)).
  - Stripe ran the web checkout.
  - Sign-in is with Apple, Google or email.
- **Frontend:** unknown. It supports iOS 18+ and Android 10+, which hints at a cross-platform framework, but that's speculation.
- **Nutrition database:** originally open-source datasets; MyFitnessPal's database since the acquisition.

## 3. Feature list (v26.50)

Sources: [App Store](https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616), [FAQ](https://www.calai.app/faq), [ASOitis teardown](https://asoitis.com/case-studies/cal-ai).

**Confirmed**
- Photo scan, with an optional depth-sensor portion estimate
- Barcode scan
- Nutrition-label scan
- "Describe your meal" text logging
- Manual search, custom foods and recipes
- Meal memory (quickly re-log past meals)
- Editable macros
- Onboarding quiz that produces a personalised calorie and macro plan
- Calories burned added back to the daily goal; leftover calories roll over
- Workout logging and step sync with Apple Health / Google Fit
- Water tracking
- Streaks, plus a $0.99 "Streak Restore" purchase
- Daily Score (0–100)
- Weight and progress tracking
- PDF export
- Dark mode
- Family plan
- Referral codes
- 15 languages
- Cloud sync

**Probable but unconfirmed:** Apple Watch support, widgets, a nutrition chat and body-scan reports (the last two seen as paid add-ons in Superwall tests). No social features found.

## 4. Business model and growth

- **Pricing:**
  - About $29.99 a year or $2.49 a month (2025).
  - Users report $19.99–$49.99 depending on the offer.
  - The annual plan is pre-selected with a 3-day trial.
- **Onboarding:**
  - About 29 screens and 16 questions.
  - "Where did you hear about us", with TikTok listed first.
  - A "Cal AI vs. without a plan" weight chart.
  - Fake permission screens shown before the real ones.
  - Ratings shown as social proof.
  - A fake loading bar, then the plan reveal.
  - Account creation, then a hard paywall.
  - Yadegari said moving sign-in to the end was the biggest single win.
- **Paywall testing (Superwall, vendor-reported):**
  - 123 experiments, 424 variants and 46 places a paywall can appear.
  - 87% of new users see a paywall, and 57% of those start a purchase.
  - Trial-to-paid conversion rose 31%.
- **Marketing:**
  - Paid Instagram and TikTok creators were the biggest channel, paid on views.
  - Referral codes during onboarding tracked which creator each user came from. [Founderpath](https://founderpath.com/resources/zach-yadegari-cal-ai-onboarding-tests-and-influencer-marketing)

## 5. Weaknesses

- **NIH study (abstract, Jul 2026, not peer reviewed):** 102 weighed meals; all apps underestimated by about a third.
  - Average miss per meal: Cal AI −345 kcal, Lose It! −333, MyFitnessPal −327, Appediet −252.
  - About 30 g of fat missed per meal, mostly hidden oils and sauces. [Healio](https://www.healio.com/news/primary-care/20260804/ai-photobased-calorietracking-tools-underestimate-them-by-33), [EurekAlert](https://www.eurekalert.org/news-releases/1136415)
- **Cal AI's own claims:** the FAQ now says "about 80% accurate", down from an earlier "90%". No method is given.
- **Raw AI models:** GPT-4o and Claude 3.5 Sonnet missed by about 36% on average. [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- **Complaints:**
  - Accuracy: mixed dishes, hidden oil, portion size.
  - Billing, which is even more common: charges after cancelling, discount pages that look fake, the short trial.

## 6. Competitors

| App | How it differs |
|---|---|
| SnapCalorie | Ex-Google Lens team; uses LiDAR depth; claims ~15% error; core features free |
| MyFitnessPal Meal Scan | Huge verified database; $19.99/mo; now owns Cal AI |
| Foodvisor | French; European foods; dietitian coaching; ~15.6% error (competitor's test) |
| Lose It! Snap It | Early photo logging in a traditional calorie app; similar NIH error |
| MacroFactor | Adaptive TDEE algorithm and coaching; AI logging behind its paywall |
| Others | PlateLens, Calorie Mama, BitePal, Nutrola, Callie (mostly Cal AI imitators) |

## Takeaway for us

The core is simple:
1. Send the photo to a vision AI.
2. Look the food up in a nutrition database.
3. Let the user correct it.

Cal AI's edge was **distribution and paywall optimisation, not technology**. Accuracy on oily and mixed dishes is weak across the whole category. The breach is a warning: lock down storage and use no PIN logins.
