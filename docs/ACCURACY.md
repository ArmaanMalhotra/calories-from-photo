# How accurate is it?

This page covers what's built into the website and works with no key. It was measured on 31 December 2026 and 1 January 2027.

[Single dishes](#result) · [Mixed plates](#mixed-plates) · [Calories on weighed plates](#calories-on-weighed-plates) · [Starting amounts](#starting-amounts) · [Typed meals](#typed-meals) · [Nutrition labels](#nutrition-labels)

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

- **It says nothing about calories or portion size.** A photo can't show weight, so the app starts from [a typical amount](PORTIONS.md) and asks you to check it. On [weighed plates](#calories-on-weighed-plates) that starting point was often far off.
- **It is about one main food.** On a mixed plate, naming any main item counted as right. The other foods are measured [below](#mixed-plates).
- **The photos are kinder than real life.** They come from Wikimedia Commons and are mostly well lit and close up. Expect worse results in dim restaurants.
- **Only common foods are covered.** The app knows 347 foods by sight. Searches used to find the photos were for foods on that list; anything else will be matched to the nearest name.
- **One reviewer set the answers.** An AI assistant labelled the photos by eye, before running the recogniser on them. Similar dishes were accepted together where a person could reasonably pick either, such as hamburger and cheeseburger.

## Mixed plates

After naming the main food, the app looks again at five parts of the photo (the corners and the middle) and offers the other foods it sees there, to add with a tap. Nothing is added for you. On 97 plates that were never used while building it:

| | Main food right | Foods named or offered | Offers shown per plate |
|---|---|---|---|
| **In the app** | **61 of 97 (63%)** | **200 of 311 (64%)** | 4.6 |
| Recogniser alone, looking closer | 69 of 97 (71%) | 206 of 311 (66%) | 4.5 |
| Recogniser alone, whole photo only (the old way) | 53 of 97 (55%) | 162 of 311 (52%) | 6.0 |

The first row is every photo put through the website itself. It is lower for two reasons: the app shrinks photos before reading them, and on 8 of the 97 it said it couldn't spot any food at all. An earlier version of this page gave only the recogniser's own score, which left those out.

| Held-out plates | In the app | Recogniser alone | The old way |
|---|---|---|---|
| Nutrition5k, 64 weighed cafeteria plates seen from above | 110 of 180 foods (61%) | 119 (66%) | 102 (57%) |
| Wikimedia Commons, 33 plates | 90 of 131 foods (69%) | 87 (66%) | 60 (46%) |

- **More than a third of foods are still missed**, so "Add another food" stays under the list. Small items, sauces and drinks are the usual ones.
- **The gain is in naming foods, not calories.** On the Nutrition5k plates, the foods the recogniser named or offered held 62% of the calories, against 61% the old way: what it newly finds there is mostly light, such as vegetables. In the app it was 58%.
- **Foods aren't added automatically.** When we tried it on the tuning plates, 15% to 41% of the added foods were wrong, depending on how cautious it was. A wrong food in your log is worse than one more tap.
- **Single dishes are about the same.** With the 115 photos above put through the app itself, the first suggestion was right on 105, as in the table. When the second look finished, the main food had changed on a few and was right on 103.
- **It takes longer.** About 0.9 seconds for the main food and 4.6 more for the rest, with two running at once on an Apple-silicon Mac. You can carry on meanwhile. If the first look was a toss-up, the main food can change when the second look finishes, so saving waits for it unless you have already chosen or changed something.

How it was done: the number and size of the parts, how they are combined and the cut-off were chosen on 80 other Nutrition5k plates (56% to 72% of foods), then fixed. The held-out plates were first scored outside the browser with up to six offers; the recogniser's rows come from the shipped worker in Chromium, where weak offers are hidden, and the app's from the built website in Chromium. Nutrition5k lists its foods and weights; we matched those names to ours. The Commons plates were labelled by eye by an AI assistant before the recogniser saw them. Gravy, on two of those plates, isn't a food the app knows and counts as missed. Every plate is in [accuracy-plates.csv](accuracy-plates.csv).

## Calories on weighed plates

The sections above are about naming foods. This one is about the number you end up with, and it's the weakest part. We took the 64 Nutrition5k plates, whose food was weighed item by item, and compared the app's calories with theirs. The middle plate held 299 kcal and 247 g. This was measured before the [smaller starting amounts](#starting-amounts) below.

| If you… | Typical (median) error | Within 20% | Right answer inside the "likely" range |
|---|---|---|---|
| save the first suggestion as it is | 219 kcal (77%) | 2 of 64 | no range is shown |
| keep only the right foods it named or offered, at the amounts it starts with | 230 kcal (69%) | 8 of 64 | 26 of 64 |
| also add the foods it missed, at the amounts it starts with | 131 kcal (42%) | 14 of 64 | 47 of 64 |
| do that and set the real weights | **50 kcal (13%)** | 38 of 64 | 51 of 64 |

- **On a mixed plate, don't save the first suggestion alone.** It is one food, and these plates hold two to five. It was too low on 58 of the 64, counting 8 where it spotted no food as zero.
- **The amount matters most.** With every weight set, the food data itself is close. Without, the app starts from what US adults typically eat, which says little about one plate. Simply answering "299 kcal" every time would have had a smaller typical error here (110 kcal) than the app at its starting amounts.
- **The "likely" range is now as wide as the error we measured.** It was a guess before, and too narrow. We set it on the 80 tuning plates so that it held for four in five with every food named, then counted on these 64: 47 at the starting amounts and 51 with real weights. It still can't know about a food nobody added, so while there are other foods to confirm the app says "Only roast turkey counted" and gives no range. An earlier version of this page also said 51 for real weights, which was wrong: the app showed a narrower range then, and the count for it was 32.
- **These are buffet plates** with small amounts of several things, photographed from above. A single dish, such as a burger or a bowl of pasta, should do better, but that hasn't been measured.

How it was done: each photo went through the built website in Chromium, and the other rows were worked out with the app's own code from the foods it showed. These are the same plates as the held-out test of [mixed plates](#mixed-plates), so they had been seen once; nothing was adjusted to this calorie result. Ingredients that don't show, such as oil and dressing, hold 16% of the plates' calories and count against the app in every row. Every plate is in [accuracy-calories.csv](accuracy-calories.csv).

## Starting amounts

The amount is the largest error, so we looked for a better one to start from. The rule for shipping was written down first: the typical calorie error on plates we had never used had to fall by at least 3 points. We then measured once, on 301 other Nutrition5k plates, with every food named correctly and nobody adjusting anything.

| Start from… | Typical (median) error | Within half | |
|---|---|---|---|
| USDA's usual servings, as before | 105 kcal (41%) | 58% | |
| what people eat of it beside other foods | 39% | | fell short, not used |
| **the same, less a tenth** | **99 kcal (37%)** | 66% | in the app now |

**This is a small gain, and it could be chance.** The fall was 3.8 points, with a 95% interval from 0.7 worse to 8.5 better. Slightly fewer plates came within 20% (29%, from 31%). Answering "273 kcal", the middle plate, every time would have been about as good (39%). No starting amount can know what's on one plate, which is why the app asks.

**Answering helps far more.** Below small there is now a fourth size, **A little**. We worked out what would happen if someone tapped the size nearest the real weight, and if 4 taps in 10 were one size off:

| On the same 301 plates | Nearest size | 4 in 10 taps one size off |
|---|---|---|
| Three sizes, as before | 30% | 33% |
| **Four sizes and the new amounts** | **22%** | **25%** |

These taps are simulated. How well people judge a size from their own plate hasn't been tested, and neither have fists or palms as a measure, so the app doesn't offer them or claim anything for them.

The "likely" range was reset on the 80 tuning plates and then held the right answer on 257 of these 301.

How it was done: the amounts come from half the people in a national survey ([details](PORTIONS.md#beside-other-foods)). Taking off a tenth was chosen on the 80 tuning plates. On the other half of the survey, at 560 sittings with two or more foods, the typical error went from 32% to 28%. The fresh plates were photographed at least 15 minutes apart from each other, and use only foods the app knows. Every plate is in [accuracy-amounts.csv](accuracy-amounts.csv).

## Typed meals

Typing "chicken burrito bowl" or "2 eggs and toast" is read by rules and USDA's food list, with no AI. We checked it against everyday phrases, each with the foods it should contain and a sensible calorie range. A phrase is right only if every food is there, nothing is counted twice and the total is in range.

| 101 phrases nobody had tried on the app | First try |
|---|---|
| **Right** | **69 (68%)** |
| A food wrong, missing or counted twice | 11 |
| Foods right, calories out of range | 21 |

That is the number to go by. The misses were then used for fixes, which bring these same phrases to 80 right, but they no longer count as unseen. The worst was "egg whites x5", read as an egg and a large helping of white rice. Others were "vodka soda" counted with a sugary soda and "avo toast" without the avocado. Trying similar wordings turned up more, such as "salad instead of fries" counting the fries.

An earlier set of 88, scored the same way, went from 43 right (49%) to 53 (60%) with the first round of work.

- **Calories outside the range are mostly too low** (11 of the 21). The app starts from USDA's usual servings, which are smaller than many restaurant ones. Check the amount, or tap "Restaurant" where it's offered.
- **When the words leave a big gap, it asks.** "Half a pizza" can be 230 or 1,270 calories, so one tap picks the size. Small, medium and large come from USDA's weight for a slice of each, at 6, 8 and 8 slices.
- **Words it doesn't know are listed as not found**, not swapped for the nearest thing.
- **Every weight typed has to end up on a food.** If one doesn't, the page says so and asks for a look before saving. Dry, raw and fat-free versions are used where USDA has them, and the page says when it doesn't. A test runs this over every everyday food in the list.
- **It understands English only**, and everyday dishes better than regional ones.

How it was done: an AI assistant wrote the phrases, foods and ranges from general knowledge. The unseen ones were written by separate assistants that were told not to look at the app. The second wrote 130; 29 had already appeared in the earlier sets and are left out. The ranges are judgement, not measurement. 277 other phrases were used to find and fix mistakes, and those went from 150 right to 209. They include a first set of 110 that was meant to be held out: it scored 43 before and 55 after the first round of work, and was then used for more fixes. The first unseen set was scored once, after that; 32 of its 120 phrases had already appeared in the earlier sets and are left out. It then showed a few more mistakes, now fixed, which bring it to 56 of 88. That last number isn't an unseen result. Every phrase is in [accuracy-typed.csv](accuracy-typed.csv), and the tests stop these scores from falling.

## Nutrition labels

A photo of a nutrition label is read on the device. The app shows the calories, protein, carbs and fat it read beside a close-up of the label, and logs them only after you say they match. A label counts as right only if every one of those numbers on it was read correctly.

| 74 labels never used while building it | Every number right |
|---|---|
| The reader with everything fixed, outside the browser | **60 of 74 (81%)** |
| The same reader in the website, in Chromium | **62 of 74 (84%)** |
| US and Canadian "Nutrition Facts" (outside the browser) | 35 of 41 (85%) |
| UK, Irish, Australian and New Zealand tables (outside the browser) | 25 of 33 (76%) |

- **About one label in five needs a number fixed.** Most of those are caught: the app says so when it couldn't read a number, or when the calories don't fit the protein, carbs and fat. That leaves 3 of the 74 (5 in the website) where a number was wrong and nothing looked off, so do compare them.
- **Usual causes:** shiny or crumpled packs, pale print, and labels that fill only a small part of the photo.
- **English labels only.** Tables in several languages work if English is one of them.
- **Fibre, sugar, salt and sodium aren't read yet.** You can type them in.
- **It takes 3 to 12 seconds** in the website, with two running at once on a busy Apple-silicon Mac. It hasn't been timed on a phone.

How it was done: 160 products with an English label photo were picked at random from [Open Food Facts](https://world.openfoodfacts.org), 90 sold in the US or Canada and 70 in the UK, Ireland, Australia or New Zealand, and split in half. The rules were written and adjusted on one half (64 of 72 usable labels right at the end). Before reading the other half, 6 of its 80 photos were left out by eye: two show no table, two have numbers cut off or hidden, and two aren't in English. The reader was then fixed and run once. Where its numbers matched the product's entry in Open Food Facts they were taken as right; every mismatch was settled by an AI assistant reading the photo. The website's run came after, with one small fix ("nil" now means 0) that one of these labels needed. It first scored 58. The website was squeezing label photos harder than intended, so we had it keep more detail and ran both halves again: the tuning half went from 60 to 62 of 72, this one from 58 to 62, and labels wrong with nothing looking off from 3 to 5 and from 5 to 5. These labels have now been read more than once, so 62 isn't a first-look result. Every label is in [accuracy-labels.csv](accuracy-labels.csv).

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
