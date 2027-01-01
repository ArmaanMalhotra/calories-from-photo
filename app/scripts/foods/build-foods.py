#!/usr/bin/env python3
"""
Builds src/data/foods.json: USDA survey foods (FNDDS) with household portions, plus the
everyday-food list in common-foods.txt, plate and bowl sizes from eaten.json (see eating-portions.py)
and weighed restaurant servings from restaurant.txt.

Download:  https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
Unzip it, then run from app/:
    python3 -I scripts/foods/build-foods.py <surveyDownload.json> src/data/foods.json

Output:
  foods:  [fdcId, name, kcal, protein, carbs, fat, fiber, sugar, sodium_mg, typicalGrams, [[portion, grams], ...]]
          (nutrients per 100 g; typicalGrams is what USDA assumes when no amount is given)
          Dishes eaten from a plate or bowl have one more value, their place in "sizes".
  sizes:  [word, small, typical, large, sittings, "main" or "any"], grams adults actually eat at a sitting.
          Where USDA already assumes more than that, its amount is the typical one.
  restaurant: {fdcId: [grams, servings weighed, USDA food, 1 if a similar dish]}
  common: [name, [other names], fdcId or [[fdcId, grams], ...], 1 if it can be recognised in a photo else 0]
"""
import json
import re
import sys
from pathlib import Path

NUTRIENTS = ["208", "203", "205", "204", "291", "269", "307"]
SKIP = re.compile(r"\b(baby|toddler|infant|human milk|as ingredient|formula)\b|\(.*(similac|enfamil|gerber).*\)", re.I)
MAX_PORTIONS = 6
# Dishes sized by the plate even though USDA also lists pieces ("1 chicken wing with sauce").
BY_PLATE = {"Pasta mixed dishes, excludes macaroni and cheese", "Stir-fry and soy-based sauce mixtures"}
BOWL = re.compile(r"soup|stew|chili|curry|ramen|broth|bowl|gumbo|bibimbap|chowder|\bdal\b|goulash|pho\b", re.I)
# In a meal category, but usually a starter, side or filling: USDA's smaller amount fits better.
NOT_THE_MEAL = re.compile(r"pasta salad|made with (light )?mayonnaise|mayo|ceviche|barbecue meat|miso|hot and sour", re.I)
MEASURED = re.compile(r"cup|\boz\b|inch|tablespoon|teaspoon|slice|package|yields?", re.I)


class Sizes:
    """Plate and bowl sizes, each distinct set stored once."""

    def __init__(self, folder):
        self.eaten = json.loads((folder / "eaten.json").read_text(encoding="utf-8"))
        self.rows = []

    def of(self, food, typical, ports):
        cat = food["wweiaFoodCategory"]["wweiaFoodCategoryDescription"]
        e = self.eaten["foods"].get(food["description"]) or self.eaten["categories"].get(cat)
        labels = [label for label, _ in ports]
        if not e or NOT_THE_MEAL.search(food["description"]) or not any("cup" in x for x in labels):
            return None
        if cat not in BY_PLATE and any(x.startswith("1 ") and not MEASURED.search(x) for x in labels):
            return None  # comes in pieces: "1 meatball"
        small, usual, large = e["small"], e["typical"], e["large"]
        if typical > usual:
            usual = round(typical)
            small = small if small <= usual * 0.85 else round(usual * 0.65)
            large = large if large >= usual * 1.15 else round(usual * 1.5)
        word = "serving" if e["basis"] == "any" else "bowl" if BOWL.search(food["description"] + cat) else "plate"
        row = [word, small, usual, large, e["sittings"], e["basis"]]
        if row not in self.rows:
            self.rows.append(row)
        return self.rows.index(row)


def num(x):
    x = round(float(x or 0), 1)
    return int(x) if x == int(x) else x


def portions(food):
    typical, out = 0, []
    for p in sorted(food["foodPortions"], key=lambda p: p.get("sequenceNumber") or 0):
        label, grams = (p.get("portionDescription") or "").strip(), num(p["gramWeight"])
        if not grams:
            continue
        if label == "Quantity not specified":
            typical = grams
        elif label and not label.startswith("Guideline") and [label, grams] not in out:
            out.append([label, grams])
    return typical, out[:MAX_PORTIONS]


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    survey = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))["SurveyFoods"]
    here = Path(__file__).parent
    rows, ids, sizes = [], {}, Sizes(here)
    for f in survey:
        amounts = {n["nutrient"]["number"]: n.get("amount") for n in f["foodNutrients"]}
        typical, ports = portions(f)
        ids[f["description"]] = f["fdcId"]
        if SKIP.search(f["description"]) or amounts.get("208") is None:
            continue
        rows.append([f["fdcId"], re.sub(r"\s+", " ", f["description"]), *[num(amounts.get(n)) for n in NUTRIENTS], typical, ports])
        size = sizes.of(f, typical, ports)
        if size is not None:
            rows[-1].append(size)
    rows.sort(key=lambda r: r[1].lower())
    kept = {r[0] for r in rows}

    common, problems = [], []
    for line in (here / "common-foods.txt").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        name, others, desc = parts[0], [o.strip() for o in parts[1].split(",") if o.strip()], parts[2]
        if desc in ids:
            ref = ids[desc]
            if ref not in kept:
                problems.append(f"{name}: {desc} was filtered out")
        else:
            ref = []
            for part in desc.split(" + "):
                m = re.fullmatch(r"(.+):(\d+)", part.strip())
                if not m or m[1] not in ids:
                    problems.append(f"{name}: no USDA food called “{part}”")
                    continue
                ref.append([ids[m[1]], int(m[2])])
        common.append([name, others, ref, 0 if len(parts) > 3 and parts[3] == "~" else 1])
    restaurant, by_name = {}, {c[0]: c[2][0][0] if isinstance(c[2], list) and len(c[2]) == 1 else c[2] for c in common}
    for line in (here / "restaurant.txt").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        name, grams, weighed, source, *similar = [p.strip() for p in line.split("|")]
        if not isinstance(by_name.get(name), int):
            problems.append(f"restaurant.txt: no single everyday food called “{name}”")
            continue
        restaurant[by_name[name]] = [int(grams), int(weighed), source, 1 if similar else 0]
    if problems:
        sys.exit("\n".join(problems))

    payload = {
        "source": "USDA FoodData Central, FNDDS 2021-2023 (October 2024). Public domain (CC0).",
        "sizes": sizes.rows,
        "restaurant": restaurant,
        "foods": rows,
        "common": common,
    }
    out = Path(sys.argv[2])
    out.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(rows)} foods and {len(common)} everyday foods ({out.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
