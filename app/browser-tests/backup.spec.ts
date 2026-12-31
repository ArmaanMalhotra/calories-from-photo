import fs from 'node:fs';
import path from 'node:path';

import type { Page } from '@playwright/test';

import { button, expect, tab, test } from './app';

const photo = `data:image/jpeg;base64,${fs.readFileSync(path.join(__dirname, '../public/samples/pad-thai.jpg')).toString('base64')}`;

/** Fills the browser the way the first version of the app stored things: 12 meals in one record, photos inside. */
async function oldLog(page: Page) {
  await page.route('**/empty.html', (r) => r.fulfill({ contentType: 'text/html', body: '<p>' }));
  await page.goto('empty.html');
  await page.evaluate(
    (photo) =>
      new Promise<void>((done, fail) => {
        const day = (n: number) => {
          const d = new Date(Date.now() - n * 864e5);
          return [d.toISOString(), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`];
        };
        const meals = Array.from({ length: 12 }, (_, i) => {
          const [at, key] = day(i % 9);
          return {
            id: i + 1, name: `Meal ${i}`, day: key, eatenAt: at, createdAt: new Date(Date.now() - i * 1000).toISOString(), photoUri: i < 2 ? photo : null, provider: null,
            kcal: 260, protein: 5, carbs: 50, fat: 1, kcalLow: 220, kcalHigh: 300,
            items: [{ name: 'Rice', grams: 200, per100: { kcal: 130, protein: 2.5, carbs: 25, fat: 0.5 }, source: 'usda', confidence: 'high' }],
          };
        });
        const q = indexedDB.open('calories-from-photo', 1);
        q.onerror = fail;
        q.onupgradeneeded = () => q.result.createObjectStore('kv');
        q.onsuccess = () => {
          const t = q.result.transaction('kv', 'readwrite');
          t.objectStore('kv').put({ version: 1, profile: null, meals, weights: { [day(2)[1]]: { kg: 70, loggedAt: day(2)[0] } }, nextId: 13 }, 'state');
          t.oncomplete = () => {
            q.result.close();
            done();
          };
        };
      }),
    photo
  );
}
const storedKeys = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((done) => {
        const q = indexedDB.open('calories-from-photo');
        q.onsuccess = () => {
          const g = q.result.transaction('kv').objectStore('kv').getAllKeys();
          g.onsuccess = () => {
            q.result.close();
            done(g.result as string[]);
          };
        };
      })
  );
const photoShows = (page: Page) => page.waitForFunction(() => [...document.images].some((i) => i.src.startsWith('blob:') && i.naturalWidth > 50));
const meal0 = (page: Page) => page.getByText('Meal 0', { exact: true }).first();
/** Phones with a share sheet get that instead of a download; tests need the file. */
const noShareSheet = (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));

test('an old log moves over, is saved as a file, and comes back in another browser', async ({ page, look, browser, baseURL }, info) => {
  await noShareSheet(page);
  await oldLog(page);
  await page.goto('');
  await expect(meal0(page)).toBeVisible();
  const keys = await storedKeys(page);
  expect(keys).not.toContain('state');
  expect(keys.filter((k) => k.startsWith('photo:'))).toHaveLength(1); // two meals share it
  await photoShows(page);
  await expect(page.getByText('Keep a copy of your log')).toBeVisible();
  await look('reminder');

  const download = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const file = info.outputPath('backup.json');
  await (await download).saveAs(file);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  expect(saved.meals).toHaveLength(12);
  expect(Object.values(saved.photos)).toEqual([photo]);
  await expect(page.getByText('Keep a copy of your log')).toBeHidden();

  await tab(page, 'Settings').click();
  const sheet = page.waitForEvent('download');
  await button(page, 'Meals as a spreadsheet').click();
  const csv = info.outputPath('meals.csv');
  await (await sheet).saveAs(csv);
  expect(fs.readFileSync(csv, 'utf8').trim().split('\r\n')).toHaveLength(13);

  const add = async (p: Page, path: string) => {
    const chooser = p.waitForEvent('filechooser');
    await button(p, 'Load a copy').click();
    await (await chooser).setFiles(path);
  };
  await add(page, file);
  await expect(page.getByText(/already here/)).toBeVisible();
  const other = info.outputPath('other.json');
  fs.writeFileSync(other, '{"a":1}');
  await add(page, other);
  await expect(page.getByText(/isn’t a backup from this app/)).toBeVisible();
  await look('settings-log');

  const elsewhere = await (await browser.newContext({ baseURL })).newPage();
  elsewhere.on('dialog', (d) => d.accept());
  await elsewhere.goto('');
  await tab(elsewhere, 'Settings').click();
  await add(elsewhere, file);
  await expect(elsewhere.getByText(/^Added 12 meals, 1 weigh-in/)).toBeVisible();
  await elsewhere.goto('');
  await expect(meal0(elsewhere)).toBeVisible();
  await photoShows(elsewhere);
  await elsewhere.context().close();
});

test('two open tabs keep each other’s meals', async ({ page, context }) => {
  await oldLog(page);
  await page.goto('');
  await expect(meal0(page)).toBeVisible();
  const second = await context.newPage();
  await second.goto('');
  await expect(meal0(second)).toBeVisible();
  await button(second, 'Log a meal').first().click();
  await button(second, /^Log Meal 1 again|Meal 1\b/).last().click(); // yesterday's
  await expect(page.getByText('Meal 1', { exact: true })).toBeVisible();
});

test('says so when the browser won’t save anything', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('no', 'SecurityError');
    };
  });
  await page.goto('');
  await expect(page.getByText(/isn’t letting the app save/)).toBeVisible();
});
