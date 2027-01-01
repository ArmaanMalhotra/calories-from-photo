/**
 * Saying a meal instead of typing it, with the browser's own speech recognition. The app gets text, never
 * the sound. Most browsers send the sound to their maker to turn it into text, so the app asks first.
 * Newer ones can say whether they'd do it on the device, but asking them that crashes the page in some
 * builds of Chromium, so the app doesn't.
 */
type Heard = { onText: (text: string, done: boolean) => void; onEnd: () => void; onProblem: (message: string) => void };

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}
type Maker = new () => Recognition;

const maker = (): Maker | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
// Foods are in English, whatever language the browser is in; keep the accent if it is an English one.
const language = () => (/^en\b/i.test(navigator.language) ? navigator.language : 'en-US');

export const canListen: boolean = !!maker();

const KEYBOARD = 'You can type, or use the microphone on your keyboard.';
const PROBLEMS: Record<string, string> = {
  'not-allowed': `This site isn’t allowed to use the microphone. ${KEYBOARD}`,
  'service-not-allowed': `This browser can’t turn speech into text here. ${KEYBOARD}`,
  'audio-capture': `No microphone was found. ${KEYBOARD}`,
  network: `Turning speech into text needs a connection in this browser. ${KEYBOARD}`,
  'no-speech': `Nothing was heard. Tap the microphone to try again. ${KEYBOARD}`,
};

/** Some browsers have the button but no service behind it, and never say so. */
const GIVE_UP_MS = 12000;

export function listen(heard: Heard): { stop: () => void } {
  let over = false;
  const end = () => {
    clearTimeout(quiet);
    if (!over) heard.onEnd();
    over = true;
  };
  const quiet = setTimeout(() => {
    heard.onProblem(PROBLEMS['no-speech']);
    end();
    r.stop();
  }, GIVE_UP_MS);
  const r = new (maker()!)();
  r.lang = language();
  r.interimResults = true;
  r.onresult = ({ results }) => {
    if (over) return;
    clearTimeout(quiet);
    const parts = Array.from(results);
    heard.onText(parts.map((p) => p[0].transcript).join(' ').replace(/\s+/g, ' ').trim(), parts.every((p) => p.isFinal));
  };
  r.onerror = ({ error }) => {
    if (!over && error !== 'aborted') heard.onProblem(PROBLEMS[error] ?? `That didn’t work. ${KEYBOARD}`);
  };
  r.onend = end;
  try {
    r.start();
  } catch {
    heard.onProblem(`That didn’t work. ${KEYBOARD}`);
    end();
  }
  return {
    // The browser may still settle on the last words; don't wait long for it.
    stop: () => {
      r.stop();
      setTimeout(end, 1500);
    },
  };
}
