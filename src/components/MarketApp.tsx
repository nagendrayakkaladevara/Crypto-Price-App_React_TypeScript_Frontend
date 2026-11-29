import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMarket } from '../hooks/useMarket';
import { useWatchlist } from '../hooks/useWatchlist';
import { searchMarkets } from '../lib/api';
import { filterCoins, sortCoins } from '../lib/sort';
import type { Coin, SortDir, SortKey } from '../lib/types';
import { formatTime, formatUsd, isValidGlobalStats } from '../lib/format';
import { watchKey } from '../lib/watch';
import CoinTable from './CoinTable';
import CoinDetail from './CoinDetail';

type BoardFilter = 'all' | 'gainers' | 'losers';

function parseHashCoinId(): string | null {
  const raw = window.location.hash.replace(/^#/, '');
  return raw || null;
}

export default function MarketApp() {
  const {
    coins,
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
  } = useMarket();
  const { ids, toggle, isWatched } = useWatchlist();

  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<Coin[]>([]);
  const [searching, setSearching] = useState(false);
  const [boardFilter, setBoardFilter] = useState<BoardFilter>('all');
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [selected, setSelected] = useState<Coin | null>(null);

  const selectCoin = useCallback((coin: Coin) => {
    setSelected(coin);
    window.location.hash = coin.id;
  }, []);

  const closeDetail = useCallback(() => {
    setSelected(null);
    history.pushState('', document.title, window.location.pathname);
  }, []);

  useEffect(() => {
    if (!coins.length) return;
    const id = parseHashCoinId();
    if (!id) return;
    const coin = coins.find((c) => c.id === id);
    if (coin) setSelected(coin);
  }, [coins]);

  useEffect(() => {
    if (!selected) return;
    const updated = coins.find((c) => c.id === selected.id);
    if (updated) setSelected(updated);
  }, [coins, selected?.id]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setRemote([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      void searchMarkets(q, source, controller.signal)
        .then((found) => {
          if (!controller.signal.aborted) setRemote(found);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (!controller.signal.aborted) setRemote([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, source]);

  const onSort = useCallback(
    (key: SortKey) => {
      if (sortKey === key) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortKey(key);
        setSortDir(key === 'name' ? 'asc' : 'desc');
      }
    },
    [sortKey],
  );

  const visible = useMemo(() => {
    const local = filterCoins(coins, query);
    const seen = new Set(local.map((coin) => watchKey(coin)));
    const extra = remote.filter((coin) => {
      const key = watchKey(coin);
      if (seen.has(key) || local.some((item) => item.id === coin.id)) {
        return false;
      }
      seen.add(key);
      return true;
    });
    let list = query.trim().length >= 2 ? [...local, ...extra] : local;
    if (boardFilter === 'gainers') {
      list = list.filter((coin) => (coin.change24h ?? 0) > 0);
    } else if (boardFilter === 'losers') {
      list = list.filter((coin) => (coin.change24h ?? 0) < 0);
    }
    if (watchlistOnly) {
      list = list.filter((coin) => isWatched(coin));
    }
    return sortCoins(list, sortKey, sortDir);
  }, [
    coins,
    remote,
    query,
    boardFilter,
    watchlistOnly,
    isWatched,
    sortKey,
    sortDir,
  ]);

  const emptyMessage = watchlistOnly
    ? 'No coins on your watchlist yet. Star a row to pin it here.'
    : searching
      ? 'Searching the full market…'
      : boardFilter === 'gainers'
        ? 'No gainers in this list.'
        : boardFilter === 'losers'
          ? 'No losers in this list.'
          : query.trim()
            ? 'No coins match your search.'
            : 'No market data yet.';

  return (
    <div className="market-shell">
      {stale && (
        <div className="stale-banner" role="status">
          Showing last known prices — refresh may be needed.
        </div>
      )}

      <header className="market-header">
        <h1 className="wordmark">Crypto Price</h1>
        <div className="header-tools">
          <label className="search-field">
            <span className="sr-only">Search coins</span>
            <input
              type="search"
              placeholder="Search name or symbol"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="search-input"
            />
          </label>
          <div className="filter-row" role="group" aria-label="Market filters">
            {(
              [
                ['all', 'All'],
                ['gainers', 'Gainers'],
                ['losers', 'Losers'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`chip-btn ${boardFilter === value ? 'chip-btn-on' : ''}`}
                aria-pressed={boardFilter === value}
                onClick={() => setBoardFilter(value)}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className={`chip-btn ${watchlistOnly ? 'chip-btn-on' : ''}`}
              onClick={() => setWatchlistOnly((v) => !v)}
              aria-pressed={watchlistOnly}
            >
              Watchlist{ids.length > 0 ? ` (${ids.length})` : ''}
            </button>
          </div>
          <div className="header-meta font-mono text-xs text-muted">
            {lastUpdated && (
              <span title="Last update">Updated {formatTime(lastUpdated)}</span>
            )}
            <button type="button" className="text-btn" onClick={refresh}>
              Refresh
            </button>
            <span className="source-tag" title="Data provider">
              {source === 'coingecko'
                ? 'CoinGecko'
                : source === 'coinpaprika'
                  ? 'CoinPaprika'
                  : 'CoinLore'}
            </span>
          </div>
        </div>
      </header>

      {isValidGlobalStats(global) && (
        <section className="stat-strip" aria-label="Global market stats">
          <div className="stat">
            <span className="stat-label">Market cap</span>
            <span className="stat-value font-mono">
              {formatUsd(global.totalMarketCap, true)}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">24h volume</span>
            <span className="stat-value font-mono">
              {formatUsd(global.totalVolume24h, true)}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">BTC dominance</span>
            <span className="stat-value font-mono">
              {global.btcDominance.toFixed(2)}%
            </span>
          </div>
        </section>
      )}

      {loading && coins.length === 0 ? (
        <div className="loading-block" aria-busy>
          <div className="loader-ring" />
          <p className="text-muted text-sm">Loading markets…</p>
        </div>
      ) : error && coins.length === 0 ? (
        <p className="error-block text-loss text-sm text-center py-12">
          {error}
          <button type="button" className="text-btn block mx-auto mt-2" onClick={refresh}>
            Try again
          </button>
        </p>
      ) : (
        <>
          <CoinTable
            coins={visible}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={onSort}
            onSelect={selectCoin}
            isWatched={isWatched}
            onToggleWatch={toggle}
            emptyMessage={emptyMessage}
          />
          {!query.trim() && hasMore && visible.length > 0 && (
            <div className="load-more">
              <button
                type="button"
                className="chip-btn"
                onClick={() => void loadMore()}
                disabled={loadingMore}
              >
                {loadingMore ? 'Loading…' : 'Load next 100'}
              </button>
              {moreError && <p className="text-loss text-sm">{moreError}</p>}
            </div>
          )}
        </>
      )}

      {selected && (
        <CoinDetail coin={selected} source={source} onClose={closeDetail} />
      )}
    </div>
  );
}