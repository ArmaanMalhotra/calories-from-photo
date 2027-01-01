import { useCallback, useEffect, useRef, useState } from 'react';

import { Alert } from '@/lib/alert';
import { getItem, setItem } from '@/lib/secure-storage';
import { canListen, listen } from '@/lib/speech';

const AGREED = 'voice.agreed.v1';

/** The microphone in the search box: on or off, and what went wrong if anything. Null where browsers can't do it. */
export function useVoice(onText: (text: string) => void) {
  const [on, setOn] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Looked up early, so that a tap starts listening at once: some browsers insist on that. */
  const agreed = useRef(false);
  const current = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    if (!canListen) return;
    getItem(AGREED).then((v) => (agreed.current ||= v === 'yes'));
    return () => current.current?.stop();
  }, []);

  const start = useCallback(() => {
    setProblem(null);
    setOn(true);
    current.current = listen({
      onText,
      onProblem: setProblem,
      onEnd: () => {
        current.current = null;
        setOn(false);
      },
    });
  }, [onText]);

  const toggle = useCallback(() => {
    if (current.current) return current.current.stop();
    if (agreed.current) return start();
    Alert.alert(
      'Use your voice?',
      'Your browser turns speech into text. Most browsers send the sound to the company that makes them, such as Google or Apple, to do it. This app only gets the words, and they stay on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          onPress: () => {
            agreed.current = true;
            setItem(AGREED, 'yes').catch(() => {});
            start();
          },
        },
      ]
    );
  }, [start]);

  return canListen ? { on, problem, toggle } : null;
}
