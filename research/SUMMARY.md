# Research Summary (read this first)

## What Cal AI is
Cal AI is an iPhone and Android app: photograph your meal, and AI estimates the calories, protein, carbs and fat.
- **Who and when:** two 17-year-olds built it in 2024.
- **Scale:** 15M+ downloads and a reported $30–50M a year.
- **Owner:** MyFitnessPal bought it in early 2026.

**Its secret wasn't technology.** It was:
- influencer marketing on TikTok and Instagram;
- a long, persuasive signup quiz;
- hundreds of paywall experiments.

## How it works under the hood
1. Send the photo to an AI vision model. Cal AI uses OpenAI and Anthropic models.
2. Look up the identified foods in a nutrition database.
3. Show the results and let the user edit them.

That's genuinely buildable by us.

## The hard part: accuracy
- An NIH study found Cal AI underestimates meals by **~345 calories on average**, mostly from oils and sauces a camera can't see.
- Every AI app misses by 25–40%. Nobody has solved this.

**Our approach to do better:**
- The AI identifies each food and estimates its **weight in grams**.
- The free USDA food database (public domain) supplies the exact nutrients.
- The app asks 1–2 quick follow-ups: "Cooked in oil?" "Ate it all?"
- It shows a **range**, not a falsely precise number, and makes editing easy.

## Who's done this before
- **Fud AI** ([github](https://github.com/apoorvdarshan/fud-ai)): a polished, free, open-source alternative already on the App Store. We're building our own simpler version and borrowing ideas from it.
- **Nut AI** ([github](https://github.com/Blueturboguy07/nut-ai)): the smartest accuracy design. We're borrowing the concept.
- Many YouTube "I vibecoded Cal AI in 2 hours" videos. Most are demos that never shipped.

## Cost
- **AI:** under $1 per 1,000 photo scans on cheap models. Google Gemini has a free tier for testing.
- **Apple:** $99/year, needed only for the App Store, TestFlight and Apple Health. **We're starting free.**

## Rules we must follow
- **Name:** can't use "Cal AI" publicly (trademark). We'll pick an original name before launch.
- **Disclaimer:** "AI estimates, not medical advice".
- **AI consent screen:** ask the user before any photo goes to an AI company (Apple requires this).
- **Privacy:** keep all data on the phone, with no accounts. That's simpler and safer; Cal AI allegedly leaked 3M users' data.
- **Licence:** MIT, which is simple and App Store-friendly.

## The plan
See [`../docs/ROADMAP.md`](../docs/ROADMAP.md). Setup steps for you are in [`../docs/SETUP.md`](../docs/SETUP.md).

## Detailed reports
- [01 – Product & company](01-product.md)
- [02 – Existing clones & vibecoders](02-existing-clones.md)
- [03 – Technical architecture & costs](03-technical.md)
- [04 – Access, App Store rules & legal](04-access-legal.md)
