# Free AI server

A tiny [Cloudflare Worker](https://developers.cloudflare.com/workers/) that lets app users scan meals
without their own AI key. It holds the project's **Groq** key as an encrypted Cloudflare secret, so the
key is never in the app, the website or this repo.

```
App / website  →  this server (adds the key)  →  Groq (qwen/qwen3.8-27b)
```

## Set it up (one time, about 5 minutes)
1. Make a free account at https://dash.cloudflare.com/sign-up
2. Get a Groq key at https://console.groq.com/keys
3. Double-click **`Set Up Free AI.command`** in the project folder. It signs you in to Cloudflare,
   publishes this server, and asks you to paste the Groq key (hidden as you type).

Then put the address it prints into `DEPLOYED_URL` in `app/src/lib/ai/hosted.ts`. The app hides the free AI until
that address is real.

Run the script again any time to change the key.

## What it allows
- `POST /v1/analyze` with `{ task: "meal_analysis" | "nutrition_label", imageBase64?, note? }`.
  The prompts come from the app's own files (`app/src/lib/ai/schema.ts`, `label-schema.ts`), so the
  server can't be used as a general chatbot.
- `GET /health` says whether the key is set (never what it is).
- Browsers may only call it from the app's website (`ALLOWED_ORIGINS`); the iPhone app is always allowed.
- Daily limits (UTC), set in `wrangler.jsonc`: per device (10), per internet connection (40), total (300).
  Failed scans aren't counted. Counters hold only hashed ids and are deleted the next day.

Groq's own free-plan limits apply on top (check https://console.groq.com/settings/limits).

## Developing
```bash
npm install
npm test            # unit tests (vitest)
npm run typecheck
echo 'GROQ_API_KEY=gsk_...' > .dev.vars   # gitignored; never commit a key
npx wrangler dev    # http://localhost:8787 — point the app at it with EXPO_PUBLIC_FREE_AI_URL
```
After changing `wrangler.jsonc`, run `npm run types`.
