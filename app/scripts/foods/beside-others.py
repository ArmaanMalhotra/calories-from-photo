#!/usr/bin/env python3
"""
Works out how much of each food US adults eat beside other foods, and writes ../../src/data/beside.json.

USDA's usual serving is for a food on its own terms; on a shared plate people often take less of it. The national
survey (see eating-portions.py for the three files to download) records every food at a sitting, so the middle
amount at sittings with two or more foods can be used instead. From app/ (needs pandas):

    python3 -I scripts/foods/beside-others.py <folder> <surveyDownload.json>

  - Adults (18+), survey-weighted middle amounts. Drinks, sauces, spreads, parts of sandwiches, salads and cereal,
    and anything under 15 g don't count as foods on the plate.
  - A food with 30 or more such sittings uses its own amount; others use the app's serving times what's usual for
    their kind (meat and fish, starches, vegetables, fruit, mixed dishes).
  - Everything is then taken down by a tenth. Survey amounts are remembered, often as a round "one cup"; that tenth
    was chosen on 80 weighed plates and half of the survey.
  - Only people with an odd survey number are used, so the other half could test the result: docs/ACCURACY.md.
"""
import json
import re
import sys
from pathlib import Path

import pandas as pd

LESS = 0.9
ENOUGH = 30
DATA = Path(__file__).resolve().parents[2] / "src/data"
DRINK = r"water|milk(?! shake)|coffee|tea$|beer|wine|liquor|juice|soft drink|drinks|smoothie|beverage"
ADDED = r"sugar|condiment|mayo|mustard|margarine|butter and|dressing|sauces|cream|jams|gravies|substitute|onions|vegetables on a|powder|olives"
IN_A_DISH = [2, 5, 9]  # survey codes for foods reported as part of cereal, salad or a sandwich
KINDS = {
    "protein": "Chicken, whole|Beef, ex|Pork|Fish|Shellfish|Turkey|Lamb|Ground beef|Sausages|Eggs|Bacon|Soy and|patties",
    "starch": "^Rice$|^Pasta, noo|potato|^Yeast|Rolls|Grits|Oatmeal|Bagels|Pancakes",
    "veg": "Broccoli|Carrots|Cabbage|vegetables$|Spinach|String|Tomatoes|Corn$|combinations|Lettuce|Coleslaw|Beans, peas",
    "fruit": "Apples|Bananas|berries|Citrus fruits|Grapes|Mango|Melons|Peach|Pears|Pineapple|fruits and|Strawb",
    "dish": "mixed dishes|Pizza|Soups|Stir|Fried rice|Macaroni and|Burritos|Burgers|Nachos|dishes$",
}


def kind(category):
    return next((k for k, pattern in KINDS.items() if re.search(pattern, category)), None)


def on_a_plate(category):
    return not re.search(DRINK, category, re.I) and not re.search(ADDED, category, re.I)


def middle(values, weights):
    v = pd.DataFrame({"v": values, "w": weights}).sort_values("v")
    return float(v.v.iloc[(v.w.cumsum() >= v.w.sum() / 2).argmax()])


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    folder = Path(sys.argv[1])
    survey = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))["SurveyFoods"]
    category = {int(f["foodCode"]): f["wweiaFoodCategory"]["wweiaFoodCategoryDescription"] for f in survey}
    code = {f["fdcId"]: int(f["foodCode"]) for f in survey}
    data = json.loads((DATA / "foods.json").read_text(encoding="utf-8"))
    rows = {r[0]: r for r in data["foods"]}

    def serving(fdc):
        r = rows[fdc]
        return data["sizes"][r[11]][2] if len(r) > 11 and r[11] is not None else r[9]

    days = []
    for day, weight in ((1, "WTDRD1"), (2, "WTDR2D")):
        p = f"DR{day}"
        d = pd.read_sas(folder / f"{p}IFF_L.xpt")[["SEQN", weight, f"{p}_020", f"{p}_030Z", f"{p}IFDCD", f"{p}IGRMS", f"{p}CCMTX"]]
        d.columns = ["person", "weight", "time", "meal", "code", "grams", "part_of"]
        days.append(d.assign(day=day))
    ages = pd.read_sas(folder / "DEMO_L.xpt")[["SEQN", "RIDAGEYR"]].rename(columns={"SEQN": "person"})
    x = pd.concat(days).merge(ages, on="person")
    x = x[(x.RIDAGEYR >= 18) & (x.weight > 0) & (x.grams >= 15) & ~x.part_of.isin(IN_A_DISH) & (x.person.astype(int) % 2 == 1)]
    x["code"] = x.code.astype(int)
    x = x[x.code.map(lambda c: on_a_plate(category.get(c, "")))]
    sitting = ["person", "day", "time", "meal"]
    x = x.groupby([*sitting, "code"], as_index=False).agg(grams=("grams", "sum"), weight=("weight", "first"))
    x = x[x.groupby(sitting).code.transform("nunique") >= 2]

    everyday = {ref for _, _, ref, _ in data["common"] if isinstance(ref, int) and ref in code}
    by_code = {code[f]: f for f in everyday}
    x["fdc"] = x.code.map(by_code)
    known = x[x.fdc.notna()].copy()
    known["share"] = known.grams / known.fdc.map(serving)
    known["kind"] = known.code.map(lambda c: kind(category[c]))
    usual = {k: middle(g.share, g.weight) for k, g in known.groupby("kind")}
    own = {f: middle(g.grams, g.weight) for f, g in known.groupby("fdc") if len(g) >= ENOUGH}

    foods = {}
    for f in sorted(everyday):
        c = category[code[f]]
        if on_a_plate(c):
            foods[f] = round(LESS * own.get(f, serving(f) * usual.get(kind(c), 1)))
    out = {
        "source": "What We Eat in America, NHANES 2021-2023 (public domain). Grams eaten beside other foods; see scripts/foods/beside-others.py.",
        "dish": round(LESS * usual["dish"], 3),
        "foods": foods,
    }
    (DATA / "beside.json").write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf-8")
    print(len(foods), "foods,", len(own), "with amounts of their own;", {k: round(v, 2) for k, v in usual.items()})


main()
