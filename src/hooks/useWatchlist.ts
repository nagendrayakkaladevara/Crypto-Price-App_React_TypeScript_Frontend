import { useCallback, useEffect, useState } from 'react';
import { watchKey } from '../lib/watch';

const STORAGE_KEY = 'crypto-watchlist';

export interface Watchable {
  id: string;
  symbol: string;
  name: string;
}

function readIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x) => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function useWatchlist() {
  const [ids, setIds] = useState<string[]>(() => readIds());

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  }, [ids]);

  const isWatched = useCallback(
    (coin: Watchable) =>
      ids.includes(watchKey(coin)) || ids.includes(coin.id),
    [ids],
  );

  const toggle = useCallback((coin: Watchable) => {
    const key = watchKey(coin);
    setIds((prev) => {
      const on = prev.includes(key) || prev.includes(coin.id);
      const without = prev.filter((item) => item !== key && item !== coin.id);
      return on ? without : [...without, key];
    });
  }, []);

  return { ids, toggle, isWatched };
}