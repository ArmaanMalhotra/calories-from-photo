#!/usr/bin/env python3
"""
Works out how much of a dish US adults actually eat at one sitting, and writes eaten.json.

The USDA survey database gives mixed dishes by the cup only, and 1 cup is well under a dinner plate. The survey
it belongs to (What We Eat in America, part of NHANES) records what people really ate, under the same food codes.

Download into one folder (public domain, about 130 MB):
    https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DR1IFF_L.xpt   first interview day
    https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DR2IFF_L.xpt   second interview day
    https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DEMO_L.xpt     ages
Then, from app/ (needs pandas):
    python3 -I scripts/foods/eating-portions.py <folder> <surveyDownload.json> scripts/foods/eaten.json

Amounts are survey-weighted quantiles over adults (18+), grouped by USDA food category:
  basis "main": only sittings where the dish supplied at least half of 150 kcal or more, so it was the meal
  basis "any":  every sitting, for foods that are usually a side
"""
import json
import sys
from pathlib import Path

import pandas as pd

MAIN = [
    "Fried rice and lo/chow mein", "Rice mixed dishes", "Pasta mixed dishes, excludes macaroni and cheese",
    "Macaroni and cheese", "Ramen and Asian broth-based soups", "Soups, broth-based", "Soups, cream-based",
    "Stir-fry and soy-based sauce mixtures", "Poultry mixed dishes", "Meat mixed dishes", "Seafood mixed dishes",
    "Bean, pea, legume dishes", "Vegetable dishes",
]
SIDE = ["Rice", "Pasta, noodles, cooked grains"]
ENOUGH = 30  # sittings needed before a single food gets its own figures


def quantiles(g, qs=(0.1, 0.25, 0.5, 0.75, 0.9)):
    g = g.sort_values("grams")
    share = g.weight.cumsum() / g.weight.sum()
    return [round(float(g.grams.iloc[(share >= q).argmax()])) for q in qs]


def summary(g):
    p10, p25, typical, p75, p90 = quantiles(g)
    # Many people report the same round amount, so the quartiles can equal the middle; step further out if so.
    small = next((x for x in (p25, p10) if x <= typical * 0.85), round(typical * 0.65))
    large = next((x for x in (p75, p90) if x >= typical * 1.15), round(typical * 1.5))
    return {"small": small, "typical": typical, "large": large, "sittings": len(g)}


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    folder = Path(sys.argv[1])
    survey = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))["SurveyFoods"]
    category = {int(f["foodCode"]): f["wweiaFoodCategory"]["wweiaFoodCategoryDescription"] for f in survey}
    names = {int(f["foodCode"]): f["description"] for f in survey}

    days = []
    for day, weight in ((1, "WTDRD1"), (2, "WTDR2D")):
        p = f"DR{day}"
        d = pd.read_sas(folder / f"{p}IFF_L.xpt")[["SEQN", weight, f"{p}_020", f"{p}_030Z", f"{p}IFDCD", f"{p}IGRMS", f"{p}IKCAL"]]
        d.columns = ["person", "weight", "time", "occasion", "code", "grams", "kcal"]
        days.append(d.assign(day=day))
    ages = pd.read_sas(folder / "DEMO_L.xpt").set_index("SEQN").RIDAGEYR
    d = pd.concat(days)
    d = d[(d.person.map(ages) >= 18) & (d.weight > 0) & d.grams.notna()]
    sitting = ["person", "day", "time", "occasion"]
    d["meal"] = d.groupby(sitting).kcal.transform("sum")
    eaten = d.groupby([*sitting, "code"], as_index=False).agg(
        grams=("grams", "sum"), kcal=("kcal", "sum"), weight=("weight", "first"), meal=("meal", "first")
    )
    eaten["category"] = eaten.code.astype(int).map(category)
    main_dish = eaten[(eaten.meal >= 150) & (eaten.kcal >= eaten.meal / 2)]

    out = {"categories": {}, "foods": {}}
    for basis, rows, cats in (("main", main_dish, MAIN), ("any", eaten, SIDE)):
        for cat in cats:
            group = rows[rows.category == cat]
            out["categories"][cat] = {**summary(group), "basis": basis}
            for code, own in group.groupby("code"):
                if len(own) >= ENOUGH:
                    out["foods"][names[int(code)]] = {**summary(own), "basis": basis}
    Path(sys.argv[3]).write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(out['categories'])} categories, {len(out['foods'])} foods with their own figures")


if __name__ == "__main__":
    main()
