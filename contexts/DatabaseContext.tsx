import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { db } from '@/db';
import { runMigrations } from '@/db/migrations';
import { seedDatabase } from '@/db/seed';
import { logDatabaseReady } from '@/utils/lifecycleLog';

type DatabaseContextType = {
  isReady: boolean;
  error: Error | null;
};

const DatabaseContext = createContext<DatabaseContextType>({
  isReady: false,
  error: null,
});

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    async function initDatabase() {
      try {
        const start = Date.now();
        await runMigrations();
        await seedDatabase();
        logDatabaseReady(Date.now() - start);
        setIsReady(true);
      } catch (e) {
        setError(e instanceof Error ? e : new Error('Database initialization failed'));
      }
    }

    initDatabase();
  }, []);

  return (
    <DatabaseContext.Provider value={{ isReady, error }}>
      {children}
    </DatabaseContext.Provider>
  );
}

export function useDatabase() {
  return useContext(DatabaseContext);
}
