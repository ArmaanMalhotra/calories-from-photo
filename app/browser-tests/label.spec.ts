import { expect, test, type Page } from '@playwright/test';

/** A made-up label, drawn by the browser and photographed as a picture. */
async function labelPicture(page: Page, turn = 2) {
  const row = (name: string, value: string, percent = '', indent = 0) =>
    `<div style="display:flex;border-top:1px solid #000;padding:3px 0 3px ${indent}px"><span style="flex:1">${name} ${value}</span><b>${percent}</b></div>`;
  const shot = await page.context().newPage();
  await shot.setViewportSize({ width: 700, height: 900 });
  await shot.setContent(`<body style="margin:0;background:#c9b79c;font:22px Helvetica,Arial,sans-serif;display:grid;place-items:center;height:900px">
    <div style="background:#fff;border:2px solid #000;padding:12px;width:400px;transform:rotate(${turn}deg)">
      <div style="font-size:44px;font-weight:900">Nutrition Facts</div>
      <div>6 servings per container</div>
      <div style="display:flex;font-weight:700"><span style="flex:1">Serving size</span>3/4 cup (60g)</div>
      <div style="border-top:10px solid #000;font-weight:700">Amount per serving</div>
      <div style="display:flex;font-weight:900;font-size:40px"><span style="flex:1">Calories</span>250</div>
      <div style="text-align:right;border-top:5px solid #000"><b>% Daily Value*</b></div>
      ${row('<b>Total Fat</b>', '9g', '12%')}${row('Saturated Fat', '1.5g', '8%', 20)}${row('<b>Sodium</b>', '140mg', '6%')}
      ${row('<b>Total Carbohydrate</b>', '38g', '14%')}${row('Dietary Fiber', '5g', '18%', 20)}${row('Total Sugars', '11g', '', 20)}${row('<b>Protein</b>', '6g')}
    </div></body>`);
  const buffer = await shot.screenshot();
  await shot.close();
  return { name: 'label.png', mimeType: 'image/png', buffer };
}

async function choose(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a photo' }).click();
  await (await chooser).setFiles(file);
}

/** Phones are asked before the download. */
async function allowDownload(page: Page) {
  const ask = page.getByRole('button', { name: /^Download \(/ });
  await expect(ask.or(page.getByText('Check the numbers')).or(page.getByText('Reading the label…')).first()).toBeVisible({ timeout: 30_000 });
  if (await ask.isVisible()) await ask.click();
}

test('a label photo fills in the numbers, which are checked before anything is saved', async ({ page }) => {
  const elsewhere: string[] = [];
  const site = new URL('/', test.info().project.use.baseURL).href;
  page.on('request', (r) => {
    if (!r.url().startsWith(site) && /^http/.test(r.url())) elsewhere.push(r.url());
  });
  await page.goto('label');
  await choose(page, await labelPicture(page));
  await allowDownload(page);

  await expect(page.getByText('Compare these with the label')).toBeVisible({ timeout: 90_000 });
  const values = await page.locator('input').evaluateAll((all) => all.map((i) => (i as HTMLInputElement).value));
  expect(values).toEqual(['250', '60', '6', '38', '9', '']);
  await expect(page.getByText(/misread|couldn’t read/)).toHaveCount(0);

  // Changing a number so it no longer fits says so, and the label wins over what was read.
  await page.locator('input').nth(0).fill('450');
  await expect(page.getByText(/may be misread/)).toBeVisible();
  await page.locator('input').nth(0).fill('260');
  await page.locator('input').nth(5).fill('Test granola');
  await page.getByRole('button', { name: 'These match the label' }).click();

  await expect(page.getByRole('heading', { name: 'Check and save' })).toBeVisible();
  await page.getByRole('button', { name: /^Save · 260/ }).click();
  await expect(page.getByText('Test granola').first()).toBeVisible();
  await expect(page.getByText(/260/).first()).toBeVisible();
  expect(elsewhere).toEqual([]);
});

test('a photo without a label says so and offers typing', async ({ page }) => {
  await page.goto('label');
  const shot = await page.context().newPage();
  await shot.setContent('<body style="background:#486">');
  const buffer = await shot.screenshot();
  await shot.close();
  await choose(page, { name: 'nothing.png', mimeType: 'image/png', buffer });
  await allowDownload(page);
  await expect(page.getByText(/couldn’t find a nutrition label/)).toBeVisible({ timeout: 90_000 });
  await page.getByRole('button', { name: 'Type the numbers instead' }).click();
  await expect(page.getByRole('heading', { name: 'New food' })).toBeVisible();
});

test('labels can be read without a connection once the reader is saved', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.goto('label');
  const file = await labelPicture(page, -3);
  await choose(page, file);
  await allowDownload(page);
  await expect(page.getByText('Compare these with the label')).toBeVisible({ timeout: 90_000 });
  await context.setOffline(true);
  await page.goto('label');
  await choose(page, file);
  await expect(page.getByText('Compare these with the label')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('input').nth(0)).toHaveValue('250');
  await context.setOffline(false);
});
