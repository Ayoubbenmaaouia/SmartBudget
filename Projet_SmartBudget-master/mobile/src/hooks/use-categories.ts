import { useEffect, useState } from 'react';

import { api, type Category } from '@/lib/api';

// Categories rarely change: fetch them once per app session.
let cache: Promise<Category[]> | null = null;

export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cache ??= api.categories.list();
    cache.then(setCategories).catch((e) => {
      cache = null; // retry next time
      setError(e instanceof Error ? e.message : String(e));
    });
  }, []);

  return { categories, error };
}
