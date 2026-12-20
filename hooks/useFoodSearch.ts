import { useState, useRef, useCallback, useEffect } from 'react';
import { searchFoods, FoodItem, OFFLINE_NO_CACHE } from '@/utils/foodSearch';
import { logEvent } from '@/utils/errorLog';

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
  const request = useRef<AbortController | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    return () => {
      request.current?.abort();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const search = useCallback((text: string) => {
    request.current?.abort();
    setFallback(false);
    setResults([]);
    setQuery(text);
    setError(null);

    if (timerRef.current) clearTimeout(timerRef.current);

    if (text.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const controller = new AbortController();
    request.current = controller;

    timerRef.current = setTimeout(async () => {
      try {
        const { items, fallback } = await searchFoods(text, controller.signal);
        // Only update if this is still the latest query
        if (!controller.signal.aborted) {
          setFallback(fallback);
          setResults(items);
          setError(null);
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          // Expected service failures belong in diagnostics, without a developer error overlay.
          const status = e instanceof Error ? e.message.match(/^USDA API error: (\d{3})$/)?.[1] : undefined;
          logEvent('food-search', searchErrorMessage(e), status ? { status } : undefined);
          setError(searchErrorMessage(e));
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 400);
  }, []);

  const clear = useCallback(() => search(''), [search]);

  return { query, results, loading, error, fallback, search, clear };
}
