#!/usr/bin/env python3
"""
Builds src/data/foods.json: USDA survey foods (FNDDS) with household portions, plus the
everyday-food list in common-foods.txt.

Download:  https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
Unzip it, then run from app/:
    python3 -I scripts/foods/build-foods.py <surveyDownload.json> src/data/foods.json

Output:
  foods:  [fdcId, name, kcal, protein, carbs, fat, fiber, sugar, sodium_mg, typicalGrams, [[portion, grams], ...]]
          (nutrients per 100 g; typicalGrams is what USDA assumes when no amount is given)
  common: [name, [other names], fdcId or [[fdcId, grams], ...], 1 if it can be recognised in a photo else 0]
"""
import json
import re
import sys
from pathlib import Path

NUTRIENTS = ["208", "203", "205", "204", "291", "269", "307"]
SKIP = re.compile(r"\b(baby|toddler|infant|human milk|as ingredient|formula)\b|\(.*(similac|enfamil|gerber).*\)", re.I)
MAX_PORTIONS = 6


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
    rows, ids = [], {}
    for f in survey:
        amounts = {n["nutrient"]["number"]: n.get("amount") for n in f["foodNutrients"]}
        typical, ports = portions(f)
        ids[f["description"]] = f["fdcId"]
        if SKIP.search(f["description"]) or amounts.get("208") is None:
            continue
        rows.append([f["fdcId"], re.sub(r"\s+", " ", f["description"]), *[num(amounts.get(n)) for n in NUTRIENTS], typical, ports])
    rows.sort(key=lambda r: r[1].lower())
    kept = {r[0] for r in rows}

    common, problems = [], []
    for line in (Path(__file__).parent / "common-foods.txt").read_text(encoding="utf-8").splitlines():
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
    if problems:
        sys.exit("\n".join(problems))

    payload = {
        "source": "USDA FoodData Central, FNDDS 2021-2023 (October 2024). Public domain (CC0).",
        "foods": rows,
        "common": common,
    }
    out = Path(sys.argv[2])
    out.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(rows)} foods and {len(common)} everyday foods ({out.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
