import type { Page } from '@playwright/test';

import { button, describeMeal, expect, tab, test, upload } from './app';

/** Everything readable or tappable that has something else on top of it, at six scroll positions. */
const covered = (page: Page) =>
  page.evaluate(async () => {
    const out = new Set<string>();
    const scrollers = [...document.querySelectorAll('*')].filter(
      (e) => e.scrollHeight > e.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.clientHeight > 150 && e.getBoundingClientRect().width > 0
    );
    const el = scrollers.at(-1);
    const max = el ? el.scrollHeight - el.clientHeight : 0;
    const name = (e: Element) => (e.getAttribute('aria-label') || (e as HTMLElement).innerText || e.tagName).slice(0, 40);
    for (const y of new Set([0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => Math.round(f * max)))) {
      if (el) {
        el.scrollTop = y;
        await new Promise((r) => setTimeout(r, 60));
      }
      const box = el?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
      for (const t of document.querySelectorAll('[role=button],[role=tab],[role=radio],input,textarea,[dir=auto],svg')) {
        const b = t.getBoundingClientRect();
        if (b.width < 4 || b.height < 4 || t.closest('[aria-hidden=true],[inert]')) continue;
        for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.15], [0.5, 0.85]]) {
          const px = b.left + b.width * fx;
          const py = b.top + b.height * fy;
          if (px < 0 || py < 0 || px > innerWidth || py > innerHeight) continue;
          if (el?.contains(t) && (py < box.top + 2 || py > box.bottom - 2)) continue; // scrolled out of view
          const top = document.elementFromPoint(px, py);
          if (!top || t.contains(top) || top.contains(t)) continue;
          out.add(`"${name(t)}" is under "${name(top.closest('[role=button]') ?? top)}" at ${y}`);
          break;
        }
      }
    }
    if (el) el.scrollTop = 0;
    return [...out];
  });

test('nothing is covered by anything else, on any screen', async ({ page }) => {
  const clear = async (screen: string) => {
    await page.waitForTimeout(600);
    expect(await covered(page), screen).toEqual([]);
  };
  await page.goto('');
  await expect(page.getByText('Log your first meal')).toBeVisible();
  await clear('first visit');
  await upload(page, 'pad-thai');
  await expect(page.getByText(/closest match/)).toBeVisible({ timeout: 75_000 });
  await clear('photo review');
  await button(page, /^Save/).click();
  await clear('one meal');
  await describeMeal(page, 'a banana');
  await button(page, /^Banana, .*Open to edit/).click();
  await button(page, 'Delete meal').click();
  await expect(button(page, 'Undo')).toBeVisible();
  await button(page, 'Undo').click();
  for (const t of ['2 eggs and toast', 'a bowl of ramen', '2 bowls of chicken curry']) await describeMeal(page, t);
  await clear('full day');
  await tab(page, 'Progress').click();
  await clear('progress');
  await tab(page, 'Settings').click();
  await clear('settings');
  for (const inner of ['onboarding', 'barcode', 'food', 'share']) {
    await page.goto(inner);
    await clear(inner);
  }
});
