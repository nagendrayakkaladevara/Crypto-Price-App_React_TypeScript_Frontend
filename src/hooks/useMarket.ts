import { useCallback, useEffect, useState } from 'react';
import {
  fetchGlobalStats,
  fetchMarketPage,
  invalidateMarketsCache,
} from '../lib/api';
import { isValidGlobalStats } from '../lib/format';
import type { Coin, GlobalStats, PriceSource } from '../lib/types';
import { watchKey } from '../lib/watch';

const REFRESH_MS = 60_000;

function mergeUnique(current: Coin[], incoming: Coin[]): Coin[] {
  const seen = new Set(current.map((coin) => watchKey(coin)));
  const next = [...current];
  for (const coin of incoming) {
    const key = watchKey(coin);
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(coin);
  }
  return next;
}

export function useMarket() {
  const [coins, setCoins] = useState<Coin[]>([]);
  const [more, setMore] = useState<Coin[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [global, setGlobal] = useState<GlobalStats | null>(null);
  const [source, setSource] = useState<PriceSource>('coingecko');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadFirst = useCallback(async (reset: boolean) => {
    setError(null);
    try {
      const result = await fetchMarketPage(1);
      setCoins(result.coins);
      setSource(result.source);
      setStale(false);
      setLastUpdated(new Date());
      if (reset) {
        setMore([]);
        setPage(1);
        setHasMore(result.hasMore);
        setMoreError(null);
      }
      const stats = await fetchGlobalStats(result.source);
      if (isValidGlobalStats(stats)) {
        setGlobal(stats);
      } else if (reset) {
        setGlobal(null);
      }
    } catch (e) {
      const message =
        e instanceof Error && e.message === 'Failed to fetch'
          ? 'Could not reach price APIs. Check your connection, then try Refresh.'
          : e instanceof Error
            ? e.message
            : 'Failed to load markets';
      setError(message);
      setCoins((prev) => {
        if (prev.length > 0) setStale(true);
        return prev;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFirst(true);
    const id = window.setInterval(() => void loadFirst(false), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadFirst]);

  const refresh = useCallback(() => {
    invalidateMarketsCache();
    setLoading(true);
    void loadFirst(true);
  }, [loadFirst]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const result = await fetchMarketPage(nextPage, source);
      setMore((prev) => mergeUnique(prev, result.coins));
      setPage(nextPage);
      setHasMore(result.hasMore);
    } catch (e) {
      setMoreError(
        e instanceof Error ? e.message : 'Could not load the next page',
      );
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, page, source]);

  return {
    coins: mergeUnique(coins, more),
    global,
    source,
    loading,
    loadingMore,
    hasMore,
    error,
    moreError,
    stale,
    lastUpdated,
    refresh,
    loadMore,
  };
}