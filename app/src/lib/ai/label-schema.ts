/**
 * What a nutrition-label reading must look like, and the prompt that asks for it.
 * No imports on purpose: the free AI server (../../../../worker) reuses this file.
 */

const num = { type: 'number' } as const;

export const LABEL_SCHEMA = {
  type: 'object',
  properties: {
    isLabel: { type: 'boolean', description: 'False if the image does not show a nutrition facts label or table.' },
    productName: { type: 'string', description: 'Product name if visible on the pack, otherwise a short description like "Granola bar".' },
    servingGrams: { ...num, description: 'Serving size in grams (or ml for drinks) as printed. 0 if not printed.' },
    servingDescription: { type: 'string', description: 'Serving size text as printed, e.g. "2/3 cup (55g)". Empty if none.' },
    kcal: { ...num, description: 'Calories (kcal) per serving. If the label only lists per 100 g, give per-100 g values and set per100Only=true.' },
    protein: { ...num, description: 'Protein grams, same basis as kcal.' },
    carbs: { ...num, description: 'Total carbohydrate grams, same basis as kcal.' },
    fat: { ...num, description: 'Total fat grams, same basis as kcal.' },
    per100Only: { type: 'boolean' },
  },
  required: ['isLabel', 'productName', 'servingGrams', 'servingDescription', 'kcal', 'protein', 'carbs', 'fat', 'per100Only'],
  additionalProperties: false,
} as const;

export const LABEL_PROMPT = `You read nutrition labels from photos for a calorie-tracking app.
Transcribe the numbers exactly as printed — do not estimate or round differently. If energy is only given in kJ, convert to kcal (divide by 4.184).
If the label has both "per serving" and "per 100 g" columns, use per serving. If there are multiple columns (e.g. "as packaged" and "prepared"), use "as packaged".
If any number is unreadable, give your best reading of the digits you can see.`;
