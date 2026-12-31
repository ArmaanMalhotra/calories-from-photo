/** Settings: whether photo recognition is on this device yet, and a way to fetch it ahead of time (on Wi‑Fi, say). */
import { useEffect, useRef, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { canRecognise, recogniserSaved, startRecogniser } from '@/lib/recognise';
import { RECOGNISER_MB } from '@/lib/recognise-types';

export function RecogniserDownload() {
  const [state, setState] = useState<'unknown' | 'none' | 'saved' | { mb: number; of: number }>('unknown');
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => {
    recogniserSaved().then((yes) => setState(yes ? 'saved' : 'none'));
    return () => stop.current?.();
  }, []);
  if (!canRecognise || state === 'unknown') return null;
  if (state === 'saved')
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Downloaded. Works without a connection.
      </ThemedText>
    );
  if (typeof state === 'object')
    return (
      <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
        Downloading · {state.mb} of {state.of} MB
      </ThemedText>
    );
  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        It needs one download of about {RECOGNISER_MB} MB, the first time you use a photo. You can do that now.
      </ThemedText>
      <Button
        title="Download now"
        variant="secondary"
        onPress={() => {
          stop.current = startRecogniser((p) =>
            setState(p.stage === 'downloading' ? { mb: Math.round(p.loaded / 1e6), of: Math.round(p.total / 1e6) } : 'saved')
          );
        }}
      />
    </>
  );
}
