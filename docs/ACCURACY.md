# How well does it recognise food?

This page covers the recogniser built into the website, the one that works with no key. It was measured on 31 December 2026.

## Result

On 115 photos that were never used while building it:

| The right food was… | Chrome | Safari's engine (WebKit) |
|---|---|---|
| the first suggestion | 105 of 115 (91%) | 105 of 115 (91%) |
| in the first 3 | 111 (97%) | 110 (96%) |
| in the first 6, one tap away | 113 (98%) | 113 (98%) |

When the app is confident it says "Not right? Tap the closest match". When it isn't, it says "We're not certain". In Chrome the first suggestion was right on 83 of the 86 confident photos and 22 of the 29 uncertain ones.

Every photo, the accepted answers and what the app said first are in [accuracy-photos.csv](accuracy-photos.csv).

## What this does not show

- **It says nothing about calories or portion size.** A photo can't show weight, so the app starts from [a typical amount](PORTIONS.md) and asks you to check it. Nothing here has been compared with weighed meals.
- **It is about one main food.** On a mixed plate, naming any main item counted as right. The other foods are measured [below](#mixed-plates).
- **The photos are kinder than real life.** They come from Wikimedia Commons and are mostly well lit and close up. Expect worse results in dim restaurants.
- **Only common foods are covered.** The app knows 347 foods by sight. Searches used to find the photos were for foods on that list; anything else will be matched to the nearest name.
- **One reviewer set the answers.** An AI assistant labelled the photos by eye, before running the recogniser on them. Similar dishes were accepted together where a person could reasonably pick either, such as hamburger and cheeseburger.

## Mixed plates

After naming the main food, the app looks again at five parts of the photo (the corners and the middle) and offers the other foods it sees there, to add with a tap. Nothing is added for you. On 97 plates that were never used while building it:

| | Main food right | Foods named or offered | Offers shown per plate |
|---|---|---|---|
| Whole photo only (before) | 53 of 97 (55%) | 162 of 311 (52%) | 6.0 |
| **Looking closer (now)** | **69 of 97 (71%)** | **206 of 311 (66%)** | 4.5 |

| Held-out plates | Before | Now |
|---|---|---|
| Nutrition5k, 64 weighed cafeteria plates seen from above | 102 of 180 foods (57%) | 119 (66%) |
| Wikimedia Commons, 33 plates | 60 of 131 foods (46%) | 87 (66%) |

- **A third of foods are still missed**, so "Add another food" stays under the list. Small items, sauces and drinks are the usual ones.
- **The gain is in naming foods, not calories.** On the Nutrition5k plates, the foods named or offered held 62% of the calories, against 61% before: what it newly finds there is mostly light, such as vegetables.
- **Foods aren't added automatically.** When we tried it on the tuning plates, 15% to 41% of the added foods were wrong, depending on how cautious it was. A wrong food in your log is worse than one more tap.
- **Single dishes are no worse:** on the 115 photos above, the first suggestion was right on 104 with and without looking closer (measured outside the browser, where the original score is one lower).
- **It takes longer.** About 0.9 seconds for the main food and 4.6 more for the rest, with two running at once on an Apple-silicon Mac. You can carry on, or save, meanwhile. If the first look was a toss-up, the main food can change when the second look finishes, unless you have already changed something.

How it was done: the number and size of the parts, how they are combined and the cut-off were chosen on 80 other Nutrition5k plates (56% to 72% of foods), then fixed. The held-out plates were first scored outside the browser with up to six offers; the table comes from the shipped worker in Chromium, where weak offers are hidden. Nutrition5k lists its foods and weights; we matched those names to ours. The Commons plates were labelled by eye by an AI assistant before the recogniser saw them. Gravy, on two of those plates, isn't a food the app knows and counts as missed. Every plate is in [accuracy-plates.csv](accuracy-plates.csv).

## Typed meals

Typing "chicken burrito bowl" or "2 eggs and toast" is read by rules and USDA's food list, with no AI. We checked it against everyday phrases, each with the foods it should contain and a sensible calorie range. A phrase is right only if every food is there, nothing is counted twice and the total is in range.

| 88 phrases never used while building it | Before | After |
|---|---|---|
| **Right** | 43 (49%) | **53 (60%)** |
| A food wrong, missing or counted twice | 21 (24%) | 12 (14%) |
| Foods right, calories out of range | 24 | 23 |

- **Calories outside the range are mostly too low** (15 of the 23). The app starts from USDA's usual servings, which are smaller than many restaurant ones. Check the amount, or tap "Restaurant" where it's offered.
- **When the words leave a big gap, it asks.** "Half a pizza" can be 230 or 1,270 calories, so one tap picks the size. Small, medium and large come from USDA's weight for a slice of each, at 6, 8 and 8 slices.
- **Words it doesn't know are listed as not found**, not swapped for the nearest thing.
- **It understands English only**, and everyday dishes better than regional ones.

How it was done: an AI assistant wrote the phrases, foods and ranges from general knowledge. The unseen ones were written by a separate assistant that was told not to look at the app. The ranges are judgement, not measurement. 277 other phrases were used to find and fix mistakes, and those went from 150 right to 209. They include a first set of 110 that was meant to be held out: it scored 43 before and 55 after the first round of work, and was then used for more fixes. The unseen set was scored once, after that; 32 of its 120 phrases had already appeared in the earlier sets and are left out. It then showed a few more mistakes, now fixed, which bring it to 55 of 88. That last number isn't an unseen result. Every phrase is in [accuracy-typed.csv](accuracy-typed.csv), and the tests stop these scores from falling.

## Nutrition labels

A photo of a nutrition label is read on the device. The app shows the calories, protein, carbs and fat it read beside a close-up of the label, and logs them only after you say they match. A label counts as right only if every one of those numbers on it was read correctly.

| 74 labels never used while building it | Every number right |
|---|---|
| The reader with everything fixed, outside the browser | **60 of 74 (81%)** |
| The same reader in the website, in Chromium | 58 of 74 (78%) |
| US and Canadian "Nutrition Facts" (outside the browser) | 35 of 41 (85%) |
| UK, Irish, Australian and New Zealand tables (outside the browser) | 25 of 33 (76%) |

- **About one label in five needs a number fixed.** Most of those are caught: the app says so when it couldn't read a number, or when the calories don't fit the protein, carbs and fat. That leaves 3 of the 74 (5 in the website) where a number was wrong and nothing looked off, so do compare them.
- **Usual causes:** shiny or crumpled packs, pale print, and labels that fill only a small part of the photo.
- **English labels only.** Tables in several languages work if English is one of them.
- **Fibre, sugar, salt and sodium aren't read yet.** You can type them in.
- **It takes 3 to 12 seconds** in the website, with two running at once on a busy Apple-silicon Mac. It hasn't been timed on a phone.

How it was done: 160 products with an English label photo were picked at random from [Open Food Facts](https://world.openfoodfacts.org), 90 sold in the US or Canada and 70 in the UK, Ireland, Australia or New Zealand, and split in half. The rules were written and adjusted on one half (64 of 72 usable labels right at the end). Before reading the other half, 6 of its 80 photos were left out by eye: two show no table, two have numbers cut off or hidden, and two aren't in English. The reader was then fixed and run once. Where its numbers matched the product's entry in Open Food Facts they were taken as right; every mismatch was settled by an AI assistant reading the photo. The website's run came after, with one small fix ("nil" now means 0) that one of these labels needed. Two other small fixes made since aren't counted. Every label is in [accuracy-labels.csv](accuracy-labels.csv).

## Method

For the photo results at the top:

1. We searched Wikimedia Commons for everyday foods and kept openly licensed photos.
2. We removed photos that weren't a serving of food: orchards, market stalls, packaging, paintings, empty cups.
3. The first 158 photos were the **tuning** set, used to choose the model, the wording of the food names and the confidence cut-off. The shipped version scores 138 of 158 (87%) on them.
4. The next 115 were the **unseen** set, labelled first and then scored once with everything fixed. The table above comes from running the shipped worker file and model in both browsers.

## Why this model

Scores on the 158 tuning photos, first suggestion right:

| Model | Right | Notes |
|---|---|---|
| **SigLIP 2 base, 4-bit** | 88% | 58 MB, Apache-2.0. Shipped (87% after compressing the food vectors) |
| SigLIP 2 base, 4-bit with half precision | 87% | 55 MB. No better |
| SigLIP base, 8-bit | 87% | 99 MB |
| CLIP ViT-B/16, 8-bit | 77% | 87 MB |
| CLIP ViT-B/32, 8-bit | 72% | 89 MB |

Apple's MobileCLIP was ruled out because its licence only allows research use.

A photo takes about 1.3 seconds on the Apple-silicon Mac used for testing, after a one-time download of about 59 MB. It hasn't been timed on a phone.
