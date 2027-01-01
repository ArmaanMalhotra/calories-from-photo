# Calories from Photo

Photograph a meal, check the food, and see its calories. Free, open source, no account and no key.

### **[Open the app](https://armaanmalhotra.github.io/calories-from-photo/)**

It opens straight on your day, in any modern browser. No meal in front of you? Tap one of the example photos; they aren't added to your log.

![Four screens: the day's calories and meals, a recognised meal, a typed meal, and progress charts](docs/images/screens.png)

<sub>Screens show example data.</sub>

**What to expect.** It names a single dish well: right first time on 105 of 115 test photos. It can't see how much is there. On 64 weighed cafeteria plates, saving the first suggestion untouched was typically 77% off, because it was one food of several. Adding every food brought that to 42%, and setting the real amounts to 13%. The starting amounts have been lowered a little since, and were 37% off on 301 other plates. So the app asks what else is on the plate and how much there was, and the calories are only as good as those answers. [All the measurements](docs/ACCURACY.md).

## What it does

- **Photo:** the food is recognised inside your browser and the photo is never uploaded. If the first guess is wrong, the right one is usually one tap away. Other foods it sees on the plate are offered to add with a tap. If you save without answering, it asks once whether that was everything, and a part-counted meal keeps saying so.
- **Type it:** "2 eggs, toast with butter and a black coffee" becomes four foods you can save or adjust. "No sugar" and "without butter" are followed, or the app says it couldn't. Just "lunch 650 kcal" works too; its protein, carbs and fat then show as not known, never as zero.
- **Search or scan a barcode:** 5,241 foods with household portions, and packaged products from Open Food Facts with sensible amounts.
- **Photograph a nutrition label:** the numbers are read on your device and shown beside the label for you to check before they're logged.
- **Your own foods:** save meals with the heart, copy numbers from a pack, or add a recipe and log it by the serving.
- **Quick add:** what you usually have around this time, one tap away on Today. Foods start from the amount you had last time.
- **Your day:** calories and macros left, a week strip, streaks and weight.
- **Your week:** averages, how it compares with the week before, and a picture of any day or week to send to someone. The picture is made on your device, and you choose whether it shows calories.
- **More if you want it:** water, exercise, and fibre, sugar and sodium. All hidden until you switch them on.
- **Works offline:** after the first visit the app opens without a connection, and can be installed like any other app. Photo recognition works offline too once it's downloaded.
- **A copy of your log whenever you want:** one file with everything, photos included, that any browser can load back. Or a spreadsheet.
- **A daily target, if you want one:** five short questions, then a number you can change.

## How accurate is it?

On 115 photos never used while building it, the first suggestion was right on 105 (91%), and the right food was in the first six on 113 (98%). [Method, limits and every photo](docs/ACCURACY.md).

Mixed plates are harder. On 97 of them, also unseen, the app named or offered 200 of the 311 foods (64%), and got the main one right on 61.

Typed meals are read by rules, not AI. On 101 everyday phrases it had never seen, 69 (68%) had every food right, none counted twice and the calories in a sensible range. When a phrase leaves a big gap, such as the size of "half a pizza", the app asks.

Nutrition labels are read on the device too. On 74 kept aside for testing, every number was right on 62 (84%). Missing or doubtful numbers are pointed out, and you confirm them before anything is saved.

**The amount is the weak spot.** A photo can't show how much is on the plate, so the app starts from [what US adults typically eat](docs/PORTIONS.md), says so, and asks. Foods that share a plate start smaller, and **A little** to **Large** are one tap away. The "likely" range beside the calories is as wide as the error we measured on other weighed plates, and isn't shown while there are foods still to confirm. [The full comparison](docs/ACCURACY.md#calories-on-weighed-plates).

## Privacy

Your log stays in your browser. Photos and meal descriptions aren't sent anywhere by default; a barcode lookup sends only the barcode number. Clearing your browser's site data erases the log, so the app offers to save a copy now and then. [Full privacy notes](PRIVACY.md).

For an AI service's breakdown of the whole plate, you can add your own Gemini, Claude or OpenAI key in Settings. Photos then go to that company.

## Status

An early release. Every change is tested in Chrome's engine and in WebKit, the engine behind Safari and iPhone browsers, but not yet on a physical phone. [This five-minute test](docs/PHONE_TEST.md) covers what only a phone can show. The iPhone app shares the same code and hasn't been run on a device; built-in photo and label reading is website-only for now. The key-based AI options haven't been tried with a real key. This project is independent of other calorie-tracking products.

## How a photo becomes a number

1. The photo is shrunk and compared, on your device, with 347 everyday foods using [SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-224). That takes one download of about 59 MB, which the browser then keeps. On phones the app asks first.
2. You confirm the food or tap another suggestion.
3. The food's USDA record supplies the nutrients, starting from a [typical plate, bowl or piece](docs/PORTIONS.md).
4. You set the amount, add anything else on the plate, and save.

## Run it yourself

```bash
cd app
npm install
npm run recogniser     # download the photo and label readers (once)
npx expo start --web   # run the website
npm run build:web      # build it, ready for any static host
npx expo start         # or scan the QR code with Expo Go on an iPhone
npm test
npm run typecheck
npx expo lint
npm run test:browser   # real browsers; see playwright.config.ts
```

The app is React Native with Expo. Web-only versions of a file end in `.web.ts` or `.web.tsx`. For the iPhone route without a terminal, see [docs/SETUP.md](docs/SETUP.md).

| Path | What's inside |
|---|---|
| `app/src/app/` | Screens |
| `app/src/lib/recognise.web.ts`, `app/public/recogniser/` | On-device photo recognition |
| `app/src/lib/label-text.ts`, `read-label.web.ts` | Reads nutrition labels on the device |
| `app/src/lib/describe.ts` | Turns typed meals into foods |
| `app/src/lib/foods.ts` | Food search and portions |
| `app/src/lib/my-foods.ts` | Saved meals, own foods, recipes and quick add |
| `app/src/lib/goals.ts` | Daily target (Mifflin-St Jeor) |
| `app/src/lib/web-store.ts`, `backup.ts` | How the log is stored, copied and restored |
| `app/src/lib/ai/` | Optional Gemini, Claude and OpenAI scanning |
| `app/scripts/` | Rebuild the food data, recogniser files, offline support and icons |
| `worker/` | Optional hosted AI server. Built and tested, not deployed, so the app hides it |
| `docs/` | [Accuracy](docs/ACCURACY.md), [hosting](docs/HOSTING.md), [portion sizes](docs/PORTIONS.md) and [roadmap](docs/ROADMAP.md) |
| `research/` | Background research. Start with [SUMMARY.md](research/SUMMARY.md) |

There's also a small [portion playground](https://armaanmalhotra.github.io/calories-from-photo/sample.html) that uses the app's own calculation. After changing the nutrition functions or USDA data, run `node scripts/build-sample.mjs` from `app/` and commit the refreshed `public/sample-data.js`.

## Credits

- Nutrition data and household portions: USDA FoodData Central, FNDDS 2021–2023 and SR Legacy (public domain)
- Plate sizes: What We Eat in America, NHANES 2021–2023 (public domain)
- Exercise: 2024 Adult [Compendium of Physical Activities](https://pacompendium.com)
- Photo recognition: SigLIP 2 by Google (Apache-2.0), run with [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT)
- Label reading: PP-OCRv5 mobile by PaddlePaddle (Apache-2.0), also run with ONNX Runtime Web
- Barcode data: Open Food Facts (ODbL)
- Example photos: Renee Comet, Paulo O ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0)) and Andy Li, via Wikimedia Commons ([details](NOTICE))

Numbers are estimates, not medical advice. Talk to a doctor or registered dietitian before making significant changes to how you eat. [MIT licence](LICENSE).
