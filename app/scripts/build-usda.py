#!/usr/bin/env python3
"""
Builds the bundled nutrition database (src/data/usda-foods.json) from the
USDA FoodData Central "SR Legacy" CSV download (public domain, CC0).

Download:  https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
Unzip it, then run:
    python3 -I scripts/build-usda.py <path-to-unzipped-folder> src/data/usda-foods.json

Output format (compact, to keep the app small). Each row is:
    [fdcId, name, categoryIndex, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, portionLabel, portionGrams]
Nutrient values are per 100 g. portionLabel/portionGrams describe a common
serving (e.g. "1 cup, chopped", 160) or are "" / 0 if USDA lists none.
"""
import csv
import json
import re
import sys
from pathlib import Path

NUTRIENTS = {
    "1008": "kcal",
    "1003": "protein",
    "1005": "carbs",
    "1004": "fat",
    "1079": "fiber",
    "2000": "sugar",
    "1093": "sodium",
}
ORDER = ["kcal", "protein", "carbs", "fat", "fiber", "sugar", "sodium"]


def read(folder: Path, name: str):
    with open(folder / name, newline="", encoding="utf-8") as f:
        yield from csv.DictReader(f)


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, out = Path(sys.argv[1]), Path(sys.argv[2])

    categories = {row["id"]: row["description"] for row in read(src, "food_category.csv")}
    cat_names = sorted(set(categories.values()))
    cat_index = {name: i for i, name in enumerate(cat_names)}
    units = {row["id"]: row["name"] for row in read(src, "measure_unit.csv")}

    # Administrative notes that add nothing for users and confuse search.
    noise = re.compile(r"\s*\((?:includes|including) foods for usda'?s food distribution program\)", re.I)

    foods = {}
    for row in read(src, "food.csv"):
        foods[row["fdc_id"]] = {
            "name": noise.sub("", row["description"]).strip(),
            "cat": cat_index.get(categories.get(row["food_category_id"], ""), -1),
            **{k: 0.0 for k in ORDER},
            "has_kcal": False,
        }

    for row in read(src, "food_nutrient.csv"):
        key = NUTRIENTS.get(row["nutrient_id"])
        food = foods.get(row["fdc_id"])
        if key and food is not None and row["amount"]:
            food[key] = float(row["amount"])
            if key == "kcal":
                food["has_kcal"] = True

    # First listed portion per food (USDA orders by seq_num).
    portions = {}
    for row in sorted(read(src, "food_portion.csv"), key=lambda r: (r["fdc_id"], int(r["seq_num"] or 0))):
        if row["fdc_id"] in portions or not row["gram_weight"]:
            continue
        amount = row["amount"].rstrip("0").rstrip(".") if "." in row["amount"] else row["amount"]
        unit = units.get(row["measure_unit_id"], "")
        unit = "" if unit == "undetermined" else unit
        desc = " ".join(p for p in [amount, unit, row["portion_description"], row["modifier"]] if p).strip()
        portions[row["fdc_id"]] = (desc, round(float(row["gram_weight"]), 1))

    rows = []
    for fdc_id, f in foods.items():
        if not f["has_kcal"]:
            continue
        label, grams = portions.get(fdc_id, ("", 0))
        rows.append(
            [int(fdc_id), f["name"], f["cat"]]
            + [round(f[k], 1) for k in ORDER]
            + [label, grams]
        )
    rows.sort(key=lambda r: r[1].lower())

    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "source": "USDA FoodData Central, SR Legacy (April 2018). Public domain (CC0).",
        "columns": ["fdcId", "name", "category", *ORDER, "portionLabel", "portionGrams"],
        "categories": cat_names,
        "foods": rows,
    }
    out.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(rows)} foods to {out} ({out.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
