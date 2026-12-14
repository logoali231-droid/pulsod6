import { useEffect, useState } from 'react';

export function usePersistentState<T>(key: string, initial: T, migrate?: (value: T) => T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return initial;
      const parsed = JSON.parse(raw) as T;
      return migrate ? migrate(parsed) : parsed;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage cheio: ignora */
    }
  }, [key, value]);

  return [value, setValue] as const;
}
