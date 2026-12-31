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

- **It says nothing about calories or portion size.** A photo can't show weight, so the app starts from the USDA's typical serving and asks you to check the amount. Nothing here has been compared with weighed meals.
- **It finds one main food, not everything on the plate.** On a mixed plate, naming any main item counted as right. You add the rest with "Add another food".
- **The photos are kinder than real life.** They come from Wikimedia Commons and are mostly well lit and close up. Expect worse results in dim restaurants.
- **Only common foods are covered.** The app knows 347 foods by sight. Searches used to find the photos were for foods on that list; anything else will be matched to the nearest name.
- **One reviewer set the answers.** An AI assistant labelled the photos by eye, before running the recogniser on them. Similar dishes were accepted together where a person could reasonably pick either, such as hamburger and cheeseburger.

## Method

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

A photo takes about 1.3 seconds on the Apple-silicon Mac used for testing, after a one-time download of about 73 MB. It hasn't been timed on a phone.
