/**
 * Gives every screen access to the database. On iPhone that's SQLite;
 * the web version (db-provider.web.tsx) uses browser storage instead.
 */
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import type { ReactNode } from 'react';

import { DB_NAME, migrateDb } from './db';

/** Must be rendered inside a <Suspense> boundary. */
export function DbProvider({ children }: { children: ReactNode }) {
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={migrateDb} useSuspense>
      {children}
    </SQLiteProvider>
  );
}

export const useDb = useSQLiteContext;
