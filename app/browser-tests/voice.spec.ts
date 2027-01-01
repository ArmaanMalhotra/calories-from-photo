import { button, expect, test } from './app';

/** Stands in for the browser's speech recognition, which needs a microphone and its maker's servers. */
const fake = () => {
  class Fake {
    onresult: (e: unknown) => void = () => {};
    onerror: (e: unknown) => void = () => {};
    onend = () => {};
    start() {
      const w = window as unknown as { say: (text: string, done: boolean) => void; refuse: () => void };
      w.say = (text, done) => {
        this.onresult({ results: [Object.assign([{ transcript: text }], { isFinal: done })] });
        if (done) this.onend();
      };
      w.refuse = () => {
        this.onerror({ error: 'service-not-allowed' });
        this.onend();
      };
    }
    stop() {
      this.onend();
    }
  }
  Object.assign(window, { SpeechRecognition: Fake, webkitSpeechRecognition: Fake });
};

test('a meal can be said out loud, after saying where the sound goes', async ({ page, look }) => {
  await page.addInitScript(fake);
  await page.goto('food');
  const mic = button(page, 'Say what you ate');

  page.once('dialog', (d) => d.dismiss());
  await mic.click();
  await expect(button(page, 'Stop listening')).toBeHidden();

  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    d.accept();
  });
  await mic.click();
  expect(asked).toContain('such as Google or Apple');
  await expect(button(page, 'Stop listening')).toBeVisible();
  await look('listening');
  await page.evaluate(() => (window as unknown as { say: (t: string, d: boolean) => void }).say('two eggs', false));
  await expect(page.getByText(/^Review ·/)).toBeVisible();
  await page.evaluate(() => (window as unknown as { say: (t: string, d: boolean) => void }).say('two eggs toast with butter and a coffee', true));
  await expect(mic).toBeHidden(); // the words are in the box now, with a button to clear them
  await expect(page.getByText(/coffee/i).first()).toBeVisible();
  await look('said');
  await button(page, 'Clear').click();

  // Asked once only; and if the browser refuses, there is another way.
  await mic.click();
  await page.evaluate(() => (window as unknown as { refuse: () => void }).refuse());
  await expect(page.getByText(/microphone on your keyboard/)).toBeVisible();
});

test('no microphone button where the browser can’t listen', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined });
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined });
  });
  await page.goto('food');
  await expect(page.getByPlaceholder(/describe your meal/)).toBeVisible();
  await expect(button(page, 'Say what you ate')).toBeHidden();
});

test('it stops by itself when nothing is heard', async ({ page }) => {
  await page.addInitScript(fake);
  await page.clock.install();
  page.on('dialog', (d) => d.accept());
  await page.goto('food');
  await button(page, 'Say what you ate').click();
  await expect(button(page, 'Stop listening')).toBeVisible();
  await page.clock.runFor(13_000);
  await expect(page.getByText(/Nothing was heard/)).toBeVisible();
  await expect(button(page, 'Say what you ate')).toBeVisible();
});
