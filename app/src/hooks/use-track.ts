/** The optional things to track besides food, and which are switched on. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getExtras, updateExtras } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { emptyExtras, type Extras } from '@/lib/extras';

export function useTrack() {
  const db = useDb();
  const [extras, setExtras] = useState<Extras>(emptyExtras);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getExtras(db).then((e) => active && setExtras(e));
      return () => {
        active = false;
      };
    }, [db])
  );
  return { extras, change: async (f: (e: Extras) => Extras) => setExtras(await updateExtras(db, f)) };
}
