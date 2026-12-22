import { foods, itemMacros, totalMacros, roundMacros, kcalRange } from './sample-data.js';

const byId = id => document.getElementById(id);
const items = foods.map(food => ({ ...food, confidence: 'medium' }));
const inputs = items.map((food, index) => {
  const label = document.createElement('label');
  const line = document.createElement('span');
  line.className = 'row';
  const amount = document.createElement('output');
  line.append(food.name, amount);
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = 0;
  slider.max = food.max;
  slider.step = 5;
  slider.value = food.grams;
  slider.setAttribute('aria-label', food.name + ' in grams');
  slider.oninput = () => { items[index].grams = Number(slider.value); render(); };
  label.append(line, slider);
  byId('portions').append(label);
  const source = document.createElement('li');
  source.textContent = food.usdaName + ' · FDC ' + food.id + ' · ' + food.per100.kcal + ' kcal per 100 g';
  byId('sources').append(source);
  return { slider, amount };
});
function render() {
  items.forEach((food, index) => {
    const {slider, amount} = inputs[index];
    slider.value = food.grams;
    amount.textContent = food.grams + ' g · ' + Math.round(itemMacros(food).kcal) + ' kcal';
  });
  const result = roundMacros(totalMacros(items));
  const {low, high} = kcalRange(items);
  byId('total').textContent = result.kcal;
  byId('range').textContent = 'Portion estimate · ' + Math.round(low) + '–' + Math.round(high) + ' kcal';
  for (const k of ['protein', 'carbs', 'fat']) byId(k).textContent = result[k] + ' g';
}
byId('reset').onclick = () => {
  items.forEach((food, i) => { food.grams = foods[i].grams; });
  render();
};
render();
