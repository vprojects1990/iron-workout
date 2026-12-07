import { useState, useRef, useCallback, useEffect } from 'react';
import { searchFoods, FoodItem, OFFLINE_NO_CACHE } from '@/utils/foodSearch';
import { logError } from '@/utils/errorLog';

/**
 * Plain words for a failed search. Only the offline case is worth spelling out; anything else
 * (an HTTP status, a database error) becomes one sentence, never raw technical text.
 */
export function searchErrorMessage(e: unknown): string {
  const message = e instanceof Error ? e.message : '';
  if (message === OFFLINE_NO_CACHE) return 'No internet connection, and nothing saved for this search yet';
  return 'Food search isn’t working right now';
}

export function useFoodSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestQueryRef = useRef('');

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const search = useCallback((text: string) => {
    setQuery(text);
    setError(null);

    if (timerRef.current) clearTimeout(timerRef.current);

    if (text.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    latestQueryRef.current = text;

    timerRef.current = setTimeout(async () => {
      try {
        const items = await searchFoods(text);
        // Only update if this is still the latest query
        if (latestQueryRef.current === text) {
          setResults(items);
          setError(null);
        }
      } catch (e) {
        if (latestQueryRef.current === text) {
          // Logged for Settings > Error Log (redact() strips the key and query params)
          logError('food-search', e);
          setError(searchErrorMessage(e));
          setResults([]);
        }
      } finally {
        if (latestQueryRef.current === text) {
          setLoading(false);
        }
      }
    }, 400);
  }, []);

  const clear = useCallback(() => {
    setQuery('');
    setResults([]);
    setError(null);
    setLoading(false);
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return { query, results, loading, error, search, clear };
}
