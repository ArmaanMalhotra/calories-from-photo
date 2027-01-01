/** Saying a meal instead of typing it. Browsers only for now (speech.web.ts); phone keyboards have a microphone too. */
export interface Listening {
  stop: () => void;
}
export interface Heard {
  /** What has been said so far; `done` once the browser has settled on it. */
  onText: (text: string, done: boolean) => void;
  onEnd: () => void;
  onProblem: (message: string) => void;
}

export const canListen: boolean = false;
export function listen(_heard: Heard): Listening {
  return { stop: () => {} };
}
