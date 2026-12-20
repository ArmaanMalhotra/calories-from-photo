# Access, Accounts, App Store Rules and Legal

*Research compiled December 2026. Some figures come from third-party guides; check official pages before paying.*

**The big decision:** you can build the app and run it on your own iPhone for close to $0. Publishing to TestFlight or the App Store, or using Expo cloud builds on a real iPhone, needs the **$99/year Apple Developer Program**.

**Don't use "Cal AI" as the public name.** The local folder can keep it, but the GitHub repo and the app need an original name.

## 1. Accounts and costs

- **Apple Account (free).**
  - Gets you Xcode and testing on your own device.
  - Apps expire 7 days after you install them; limit of 3 apps and 3 devices.
  - No TestFlight, push notifications, in-app purchases or iCloud.
  - [Compare memberships](https://developer.apple.com/support/compare-memberships/)
- **Apple Developer Program: $99/year,** confirmed. Unlocks TestFlight (up to 10,000 testers; each build lasts 90 days) and the App Store. [Programs](https://developer.apple.com/programs/)
- **Expo (free plan).**
  - 15 iOS cloud builds a month in a slow queue; the Starter plan is $19 a month.
  - **Correction (checked 20 Dec 2026):** Expo Go was stuck on SDK 54 for part of 2026 ([changelog](https://expo.dev/changelog/expo-go-and-app-store-may-2026)). The App Store version now supports only the **latest** SDK (58), so we use SDK 58. Libraries that aren't bundled in Expo Go, such as HealthKit and widgets, still need development builds.
- **AI keys:**
  - **Anthropic:** no free tier; $5 minimum top-up. Haiku 5.5 costs $0.10 / $0.50 per million tokens (input / output).
  - **OpenAI:** no free credits; $5 minimum. Doesn't train on API data by default and keeps it up to 30 days.
  - **Google AI Studio (Gemini):** has a **real free tier**, but free-tier prompts may be used and read by reviewers. Fine for testing, not for other people's data. [Pricing](https://aistudio.google.com/docs/pricing)
- **USDA FoodData Central key (free):** 1,000 requests per hour. Data is public domain (CC0); credit it. [Sign up](https://fdc.nal.usda.gov/api-key-signup)
- **GitHub (free).**

## 2. Hardware and software

- **Xcode 27.x needs macOS Tahoe 26.6+.** The download is about 3 GB and grows to 5–9 GB installed; each simulator adds about 8.5 GB. Keep 40 GB free.
- Expo cloud builds avoid Xcode, but **installing them on a real iPhone needs the paid Apple account.**
- **Expo Go needs no Xcode and no paid account.** That's our free path.
- App Store uploads must be built with Xcode 26+ (since Apr 2026).
- Developer Mode on the iPhone only matters for development builds, not Expo Go.

## 3. App Store review rules for health and nutrition apps

Source: [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/).

- **1.4.1:** apps that give health estimates get extra scrutiny. Label calories as **AI estimates**; add "not medical advice" and "check with a doctor" in the app and the App Store listing.
- **5.1.2(i): disclose sharing with third-party AI and get explicit permission.** A calorie app was rejected for this and fixed it with a full-screen consent screen. [Story](https://tsukutta.app/en/stories/user-945efd4b/tabememo-ai-consent-rejection)
- **5.1.1(v):** if the app has accounts, they must be deletable inside the app. No accounts means no problem.
- **Privacy policy** web page required. **Privacy labels:** declare Photos and Health & Fitness if photos go to an AI provider.
- **5.1.3 (HealthKit):** no ads or data mining, no inaccurate writes to Apple Health, no health data in iCloud.
- **4.3 (copycat/spam):** needs real differentiation, e.g. open source, your own key, local-only data.
- **5.2.1:** no copying other brands' names, artwork or metadata.
- **Cal AI's April 2026 removal** was about billing and in-app purchase tricks. Don't copy its paywall. [9to5Mac](https://9to5mac.com/2026/04/21/popular-calorie-tracker-briefly-pulled-from-app-store-over-iap-and-billing-violations/)
- **EU trader status (DSA):** traders on an individual account have their contact details shown publicly. A hobbyist with no monetisation may not count as a trader.

## 4. Legal and intellectual property

- **Trademarks:** "CAL AI" filings exist, and MyFitnessPal owns the product. Use a different name and logo and none of their screenshots.
- **Features aren't protected; designs and wording can be.** Build our own design.
- **License: MIT (recommended).**
  - Simple and App Store-compatible.
  - GPL and AGPL conflict with App Store terms; VLC was pulled in 2011 over this. Projects like Signal and Nextcloud get around it with an App Store exception.
- **Data licenses:**
  - USDA: public domain; credit it.
  - Open Food Facts: database ODbL, entries DbCL, photos CC BY-SA. Credit it in the app.

## 5. Privacy

- **GDPR:** calorie logs plus weight are likely Article 9 health data, so explicit opt-in consent is needed.
- **Washington My Health My Data Act:** no revenue threshold; requires opt-in consent and a health-data privacy policy; individuals can sue.
- **CCPA:** mainly businesses above a revenue threshold of roughly $25M; unlikely to apply at first.
- **Data that stays on the phone** (no accounts, no analytics) avoids most obligations.
- **Sending photos to an AI provider** means:
  - a consent screen;
  - naming the provider in the privacy policy;
  - updated privacy labels;
  - using a paid tier that doesn't train on your data.

## 6. Ways to distribute

1. **People build it themselves:** free, but they need a Mac and Xcode and must reinstall every 7 days. Developers only.
2. **Free App Store app with bring-your-own key:** $99 a year, nothing per user. **The most common choice for open-source AI apps.**
3. **Hosted:** abuse controls, accounts and heavier privacy duties. Later.
4. **AltStore PAL:** EU, Japan and Brazil only; Apple's malware check instead of App Review; still needs the paid account.

## Day 1 setup checklist (our free path)

| # | Step | Cost |
|---|---|---|
| 1 | Install **Expo Go** from the App Store on your iPhone | $0 |
| 2 | Get a **Gemini API key** at aistudio.google.com (free tier, testing only) | $0 |
| 3 | Claude installs Node and creates the project | $0 |
| 4 | Create a **GitHub** account (for the open-source release) | $0 |
| 5 | Optional: get a USDA FoodData Central key | $0 |
| 6 | Pick an original app name | $0 |
| 7 | Later: Apple Developer Program, for Apple Health, widgets, TestFlight and the App Store | $99/yr |
| 8 | Later: publish a privacy policy page (GitHub Pages works) | $0 |
