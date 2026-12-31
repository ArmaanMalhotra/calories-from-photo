/** Someone's own foods and usual amounts, read again each time the screen is shown. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { addDays, dayKey, getExtras, getLastAmounts, updateExtras } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import type { LastAmounts, MyFood } from '@/lib/my-foods';

export function useMyFoods() {
  const db = useDb();
  const [state, setState] = useState<{ mine: MyFood[]; last: LastAmounts; ready: boolean }>({ mine: [], last: {}, ready: false });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getExtras(db), getLastAmounts(db, addDays(dayKey(), -90))]).then(([e, last]) => {
        if (active) setState({ mine: e.foods, last, ready: true });
      });
      return () => {
        active = false;
      };
    }, [db])
  );

  const put = async (foods: (now: MyFood[]) => MyFood[]) => {
    const e = await updateExtras(db, (x) => ({ ...x, foods: foods(x.foods) }));
    setState((s) => ({ ...s, mine: e.foods }));
  };
  return {
    ...state,
    /** Adds a food, or replaces the one with the same id where it stands. */
    keep: (f: MyFood) => put((now) => (now.some((x) => x.id === f.id) ? now.map((x) => (x.id === f.id ? f : x)) : [f, ...now])),
    forget: (id: string) => put((now) => now.filter((x) => x.id !== id)),
  };
}
