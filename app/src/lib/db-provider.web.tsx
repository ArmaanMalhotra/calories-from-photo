/**
 * Web version of the database provider: loads the saved log once, then hands the
 * same WebDb to every screen.
 */
import { createContext, use, useContext, type ReactNode } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { mealLogged } from '@/hooks/use-log';
import type { WebDb } from './db.web';
import { openWebDb } from './web-store';

let dbPromise: Promise<WebDb | null> | null = null;
const DbContext = createContext<WebDb | null>(null);

/** Must be rendered inside a <Suspense> boundary. */
export function DbProvider({ children }: { children: ReactNode }) {
  // An unreadable log must never be mistaken for an empty one, or the next meal would be saved over it.
  dbPromise ??= openWebDb(mealLogged).catch(() => null);
  const db = use(dbPromise);
  if (!db)
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignSelf: 'center', maxWidth: 420, padding: 24, gap: 16 }}>
        <ThemedText style={{ fontSize: 22, fontWeight: 700 }}>Your log couldn’t be opened</ThemedText>
        <ThemedText>It hasn’t been changed. Reloading usually fixes this. If it doesn’t, close other tabs with this app and try again.</ThemedText>
        <Button title="Reload" onPress={() => location.reload()} />
      </View>
    );
  return <DbContext.Provider value={db}>{children}</DbContext.Provider>;
}

export function useDb(): WebDb {
  const db = useContext(DbContext);
  if (!db) throw new Error('useDb must be used inside <DbProvider>');
  return db;
}
