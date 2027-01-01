/** Every food and amount typed is counted, and nothing else is, or the page says so and asks for a look. */
import { answer, describeMeal } from '../describe';
import { commonFoods, normalise } from '../foods';
import { totalMacros } from '../nutrition';

const read = (text: string) => {
  const d = describeMeal(text);
  return { ...d, kcal: Math.round(totalMacros(d.items).kcal), names: d.items.map((i) => i.name), grams: d.items.reduce((n, i) => n + i.grams, 0) };
};
const everyday = commonFoods().map((c) => c.name.toLowerCase()).filter((n) => n !== 'pretzel, soft');
/** Every third one where there are many wordings to try: each takes a moment. */
const some = everyday.filter((_, i) => i % 3 === 0);

describe('every everyday food', () => {
  it.each(['100g %', '% 100g', '100 g of %', '%, 100g'])('takes a typed weight: "%s"', (pattern) => {
    const wrong = everyday.filter((n) => {
      const d = read(pattern.replace('%', () => n));
      return Math.abs(d.grams - 100) > 3 && !d.unsure;
    });
    expect(wrong).toEqual([]);
  });

  it.each(['dry %', '% uncooked', 'raw %', 'fat free %', 'skinny %', '% 0%'])('never turns "%s" into another food', (pattern) => {
    const wrong = some.filter((n) => {
      const before = read(n);
      const after = read(pattern.replace('%', () => n));
      return after.items.length > before.items.length;
    });
    expect(wrong).toEqual([]);
  });

  it('is counted beside another one, or the page says it isn’t', () => {
    const wrong: string[] = [];
    const sides = ['chips', 'salad', 'rice', 'toast', 'soup', 'milk'];
    for (const n of some)
      for (const s of sides) {
        if (n.includes(s)) continue;
        const d = read(`${n} and ${s}`);
        const all = normalise(d.items.map((i) => `${i.name} ${i.dish ?? ''} ${i.usdaName ?? ''}`).join(' '));
        const one = read(n);
        if (d.items.length <= one.items.length && !d.notes && !everyday.some((e) => normalise(e).sort().join() === normalise(d.names[0] ?? '').sort().join())) wrong.push(`${n} and ${s} => ${d.names.join(' + ')}`);
        else if (!normalise(s).every((w) => all.includes(w)) && s !== 'chips') wrong.push(`${n} and ${s} => ${d.names.join(' + ')}`);
      }
    expect(wrong).toEqual([]);
  });
});

describe('the second review', () => {
  it('counts both halves of "steak and chips", and asks which chips', () => {
    for (const main of ['steak', 'chicken', 'eggs', 'sausage']) {
      const d = read(`${main} and chips`);
      expect(d.items).toHaveLength(2);
      expect(d.names[1]).toBe('French fries');
      expect(d.question?.options).toHaveLength(2);
      expect(answer(d, d.question!.options[1]).items[1].name).toBe('Potato chips');
      expect(answer(d, d.question!.options[1]).items).toHaveLength(2);
    }
    expect(read('steak, chips').names).toEqual(read('steak and chips').names);
    expect(read('turkey sandwich and chips').names[1]).toBe('Potato chips');
    expect(read('cheese and onion crisps').items).toHaveLength(1);
    expect(read('banana chips').items[0].usdaName).toBe('Banana chips');
    for (const text of ['chicken and salad', 'chicken and bacon salad', 'steak and pie', 'chicken and soup']) expect(read(text).items.length).toBeGreaterThan(1);
  });

  it.each([
    ['pasta 100g dry', 371], ['dry pasta 100g', 371], ['100g uncooked spaghetti', 371], ['rice 75g uncooked', 274], ['uncooked rice 75g', 274], ['75g rice (dry weight)', 274],
    ['100 g dry lentils', 352], ['dried lentils 100g', 352], ['50g dry oats', 190], ['200g raw chicken breast', 240], ['chicken breast 200g raw', 240], ['60g uncooked quinoa', 221], ['rice (uncooked), 75g', 274], ['rice, 75g, uncooked', 274], ['40g dry cereal', 152],
  ])('%s is weighed before cooking', (text, kcal) => {
    const d = read(text);
    expect(d.items).toHaveLength(1);
    expect(Math.abs(d.kcal - kcal)).toBeLessThan(kcal * 0.04);
  });

  it('uses the weight that was typed', () => {
    expect(read('cereal 40g')).toMatchObject({ grams: 40, items: [{}] });
    expect(read('40g cereal 200ml milk').items.map((i) => i.grams)).toEqual([40, 200]);
    expect(read('bran flakes 30g with 150ml milk').items.map((i) => i.grams)).toEqual([30, 150]);
    expect(read('cereal with milk').items).toHaveLength(2);
    expect(read('cereal and oat milk').items).toHaveLength(2);
    expect(read('salmon 150g raw with rice 60g uncooked').kcal).toBe(501);
    for (const text of ['chicken and rice 400g', 'chicken and rice, 400g', 'rice and beans 400g']) {
      expect(Math.abs(read(text).grams - 400)).toBeLessThan(2);
      expect(read(text).notes).toContain('Read as 400 g altogether.');
    }
    expect(read('toast and butter 10g').items.at(-1)?.grams).toBe(10);
    expect(read('chicken 150g and rice 200g').items.map((i) => i.grams)).toEqual([150, 200]);
  });

  it('finds the nonfat one, or keeps the ordinary name and says so', () => {
    expect(read('fat free yogurt').kcal).toBeLessThan(read('yogurt').kcal * 0.7);
    expect(read('greek yogurt 0%').kcal).toBeLessThan(read('greek yogurt').kcal * 0.75);
    expect(read('greek yogurt, 0% fat, 170g').kcal).toBe(100);
    expect(read('0% greek yogurt').kcal).toBe(read('greek yogurt 0%').kcal);
    expect(read('skinny latte').kcal).toBe(108);
    expect(read('latte with skim milk')).toMatchObject({ kcal: 108, items: [{}] });
    expect(read('light mayo').kcal).toBeLessThan(read('mayo').kcal / 2);
    const d = read('fat free brownie');
    expect(d.names).toEqual(['Brownie']);
    expect(d.notes?.join()).toMatch(/no fat-free brownie/);
    expect(read('fat free milk').items[0].usdaName).toMatch(/skim/);
  });

  it('doesn’t add a sausage to bacon and beans', () => {
    expect(read('2 eggs, bacon and beans on toast').names.join()).not.toMatch(/sausage/i);
    expect(read('bacon and beans').items).toHaveLength(2);
    expect(read('iced coffee with sugar').items.map((i) => i.usdaName).join()).not.toMatch(/cream/i);
  });

  it('counts an ingredient once', () => {
    expect(read('omelette with 2 eggs').kcal).toBe(read('2 egg omelette').kcal);
    expect(read('2 egg omelette').items.map((i) => i.name)).toEqual(['Omelette']);
    expect(read('sandwich with 2 slices bread').kcal).toBe(read('sandwich').kcal);
    expect(read('sandwich with two slices of brown bread').items).toHaveLength(1);
    expect(read('omelette with 2 eggs and cheese').items.filter((i) => /cheese/i.test(i.name))).toHaveLength(1);
    expect(read('porridge made with 40g oats and 250ml milk').items.map((i) => i.grams)).toEqual([40, 250]);
    expect(read('smoothie with banana, strawberries and 200ml milk').names.join()).not.toMatch(/smoothie/i);
    expect(read('smoothie and toast').names.join()).toMatch(/smoothie/i);
    const three = read('3 egg omelette with cheese');
    expect(three.kcal).toBeGreaterThan(read('cheese omelette').kcal * 1.3);
  });

  it('knows a whole bottle of wine', () => {
    expect(read('a bottle of wine').kcal).toBeGreaterThan(600);
    expect(read('half a bottle of wine').kcal).toBeLessThan(330);
  });
});

it.each([
  ['porridge with oats and milk', ['Porridge']],
  ['porridge made with 40g oats and 200ml milk', ['Oats', 'Milk']],
  ['ham sandwich', ['Ham sandwich']],
  ['ham and cheese sandwich', ['Ham and cheese sandwich']],
])('%s: nothing twice, nothing extra', (text, names) => {
  expect(describeMeal(text).items.map((i) => i.name.replace(/^Dry oats$/, 'Oats'))).toEqual(names);
});

it.each(['diet coke 330ml', '330ml diet coke', 'diet coke, 330ml', 'coke zero 500ml', 'pepsi max 330ml', 'coke 330ml no sugar', 'sprite zero 1 can', 'burger, sugar free lemonade 250ml'])(
  '%s stays sugar-free with its amount', (text) => {
    const drink = describeMeal(text).items.at(-1)!;
    expect(drink.name).toMatch(/^Sugar-free/);
    expect(totalMacros([drink]).kcal).toBeLessThan(15);
  });

it.each([
  ['omelette', ['Omelette']],
  ['omelette no cheese', ['Omelette']],
  ['omelette with 3 eggs and ham', ['Omelette', 'Ham']],
  ['150g frozen peas', ['Peas']],
  ['soup and a roll', ['Vegetable soup', 'Dinner roll']],
  ['overnight oats with 50g oats and 200ml milk', ['Oats', 'Milk']],
  ['protein shake with 30g whey and 250ml milk', ['Whey, sweet, dry', 'Milk']],
])('%s: only what was typed', (text, names) => {
  expect(describeMeal(text).items.map((i) => i.name)).toEqual(names);
});

it.each([
  ['2 x 330ml beer', [['Beer', 660]]],
  ['3 x 25g crisps', [['Crisps', 75]]],
  ['tin of tuna 145g drained', [['Tuna', 145]]],
  ['half a tin of beans', [['Baked beans', 200]]],
  ['spaghetti 75g dry with bolognese sauce 150g', [['Pasta, uncooked', 75], ['Bolognese sauce', 150]]],
])('%s: the amounts typed', (text, want) => {
  expect(describeMeal(text).items.map((i) => [i.name, Math.round(i.grams)])).toEqual(want);
});

it('leaves mayonnaise out of a tuna sandwich when asked', () => {
  const names = (t: string) => describeMeal(t).items.map((i) => i.name);
  expect(names('tuna sandwich no mayo')).toEqual(['Bread', 'Tuna']);
  expect(names('tuna sandwich without mayo and an apple')).toEqual(['Bread', 'Tuna', 'Apple']);
  const kcal = (t: string) => totalMacros(describeMeal(t).items).kcal;
  expect(kcal('tuna sandwich no mayo')).toBeLessThan(kcal('tuna sandwich') - 100);
  expect(kcal('2 tuna sandwiches no mayo')).toBeCloseTo(2 * kcal('tuna sandwich no mayo'), 0);
});

it('takes the cheese out of a sandwich USDA lists both ways, and counts plurals as the same sandwich', () => {
  const [item] = describeMeal('turkey sandwich no cheese').items;
  expect(item).toMatchObject({ name: 'Turkey sandwich', usdaName: 'Turkey sandwich on white' });
  expect(describeMeal('turkey sandwich no cheese').notes).toBeUndefined();
  expect(describeMeal('2 ham sandwiches').items).toMatchObject([{ name: 'Ham sandwich', grams: 230 }]);
});
