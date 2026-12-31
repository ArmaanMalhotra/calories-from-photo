import type { Page } from '@playwright/test';

import { agree, button, expect, tab, test } from './app';

const offlineReady = (page: Page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

test('works without a connection after the first visit, photos included', async ({ page, context }) => {
  await page.goto('');
  await offlineReady(page);
  await button(page, 'Try the cheeseburger photo').click();
  await agree(page);
  await expect(page.getByText(/closest match/i).first()).toBeVisible({ timeout: 75_000 });
  await context.setOffline(true);

  await page.goto('');
  await expect(page.getByText('Log your first meal')).toBeVisible();
  await button(page, 'Try the pad thai photo').click();
  await expect(page.getByText(/closest match/i).first()).toBeVisible({ timeout: 60_000 });
  await button(page, /^Save/).click();
  await expect(button(page, /^Pad Thai, .*Open to edit/)).toBeVisible();
  await page.goto('settings'); // an inner address, opened directly
  await expect(page.getByText(/Works without a connection/)).toBeVisible();
  await tab(page, 'Today').click();
  await expect(button(page, /^Pad Thai, .*Open to edit/)).toBeVisible();
});

test.describe('when this site can’t serve the model', () => {
  test.use({ serviceWorkers: 'block' }); // so the test can stand in for both hosts

  test('it comes from its original host, and damaged parts are refused', async ({ page, isMobile, browserName }) => {
    test.skip(!isMobile || browserName === 'webkit', 'Same code everywhere; one run is enough');
    const parts: { file: string; at: number; bytes: number }[] = (await (await page.request.get('recogniser/model-parts.json')).json()).parts;
    let fromSource = 0;
    await page.context().route(/model-\w+-1\.bin$/, (r) => r.fulfill({ status: 503 }));
    await page.context().route(/model-\w+-2\.bin$/, (r) => r.fulfill({ body: Buffer.alloc(parts[2].bytes) }));
    await page.context().route('https://huggingface.co/**', async (r) => {
      fromSource++;
      const at = Number(/bytes=(\d+)-/.exec(r.request().headers().range)![1]);
      const part = parts.findIndex((p) => p.at === at);
      const good = await fetch(new URL(`recogniser/${parts[part].file}`, test.info().project.use.baseURL));
      await r.fulfill({ status: 206, body: Buffer.from(await good.arrayBuffer()), headers: { 'access-control-allow-origin': '*' } });
    });
    await page.goto('');
    await button(page, 'Try the cheeseburger photo').click();
    await expect(page.getByText(/one-time download of about \d+ MB/)).toBeVisible();
    await agree(page);
    await expect(page.getByText(/closest match/i).first()).toBeVisible({ timeout: 75_000 });
    expect(fromSource).toBe(2);
  });
});
