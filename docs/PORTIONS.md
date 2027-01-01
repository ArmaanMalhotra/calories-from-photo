# Where the starting amounts come from

A photo can't show weight, so every meal starts from an assumption. This page says which one. The app shows the source under the size buttons, and you can always change the amount.

## Dishes on a plate or in a bowl

The USDA survey database measures mixed dishes by the cup. One cup of pad thai is 200 g and about 308 kcal, well under a dinner plate, so starting there makes logs run low.

The survey behind that database, *What We Eat in America* (part of NHANES, August 2021 to August 2023), records what 4,984 adults really ate. We took the sittings where a dish supplied at least half the calories, so it was the meal and not a side, and found the middle amount.

| Kind of dish | USDA's assumption | Small | **Plate or bowl** | Big | Sittings |
|---|---|---|---|---|---|
| Fried rice, lo mein, pad thai | 200 g | 210 g | **297 g** | 393 g | 112 |
| Pasta dishes | 250 g | 250 g | **375 g** | 500 g | 679 |
| Rice dishes | 121 to 300 g | 180 g | **245 g** | 392 g | 97 |
| Ramen, pho | 245 g | 322 g | **440 g** | 812 g | 114 |
| Broth soups | 245 g | 440 g | **525 g** | 812 g | 293 |
| Stir-fries | 121 to 189 g | 183 g | **252 g** | 393 g | 144 |
| Stews, chilli, meat dishes | 192 to 255 g | 223 g | **300 g** | 498 g | 462 |

"Small" and "Big" mark roughly the lowest and highest quarter. Foods with at least 30 sittings of their own, such as spaghetti with meat sauce, use their own figures. If USDA already assumes more, we keep its amount. Rice and plain pasta use every sitting, because they are usually sides.

## Beside other foods

People usually take less of a food when there are others on the plate. Once a photo's meal has two or more foods, each one starts from the middle amount US adults ate at sittings with other foods, less a tenth. Rice, for example, goes from 163 g to 147 g. It goes back if you remove the other food, and an amount you've chosen is never changed. Drinks and sauces don't count as another food. Typed meals aren't affected, because they already tend to come out low.

The amounts come from the same survey, using half of its people so that the other half could check them. [How much this helps](ACCURACY.md#starting-amounts): a little.

## Restaurant

USDA weighed servings from real restaurants for its SR Legacy database: 741 g for an order of lo mein, 554 g for spaghetti with meat sauce, 457 g for lasagna. **Restaurant** uses those weights. For pad thai, carbonara and Alfredo it uses a similar dish, and says so. A takeaway order often feeds more than one person.

## Everything else

Foods you count, such as an egg, a banana or a burger, start from USDA's usual serving.

## Packaged foods

A scanned product starts from the serving on its pack, when Open Food Facts has it. When it doesn't, the product's category is matched to a USDA food (hazelnut spreads to "chocolate hazelnut spread", for example) and USDA's usual serving is used. When neither is known, the app starts from 100 g and says so. The screen always says which of these it used.

## Your own amounts

Once you've logged a food, search and photo results start from the amount you had last time, and say so. A photo's starting amount that you never touched doesn't count as yours.

## Limits

- People describe what they ate from memory, and tend to under-report.
- The figures are for US adults and may not match your plate.
- On [weighed plates](ACCURACY.md#starting-amounts), the starting amounts were typically 37% off in calories with every food right.

The scripts are [eating-portions.py](../app/scripts/foods/eating-portions.py), [beside-others.py](../app/scripts/foods/beside-others.py) and [build-foods.py](../app/scripts/foods/build-foods.py); the restaurant weights are listed in [restaurant.txt](../app/scripts/foods/restaurant.txt).
