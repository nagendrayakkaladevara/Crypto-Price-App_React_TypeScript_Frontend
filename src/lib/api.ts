import type {
  ChartRange,
  ChartSeries,
  Coin,
  GlobalStats,
  PriceSource,
} from './types';

const COINGECKO = 'https://api.coingecko.com/api/v3';
const COINPAPRIKA = 'https://api.coinpaprika.com/v1';
const COINLORE = 'https://api.coinlore.net/api';

const MARKETS_CACHE_MS = 30_000;
const PAGE_SIZE = 100;
const MAX_PAGES = 5;

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

async function fetchJsonRetry<T>(
  url: string,
  attempts = 3,
  signal?: AbortSignal,
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetchJson<T>(url, signal);
    } catch (err) {
      if (isAbort(err)) throw err;
      lastError = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Request failed');
}

interface GeckoMarketRow {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number;
  market_cap_rank: number;
  total_volume: number;
  price_change_percentage_1h_in_currency?: number | null;
  price_change_percentage_24h?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  sparkline_in_7d?: { price?: number[] };
}

interface GeckoGlobal {
  data: {
    total_market_cap: { usd: number };
    total_volume: { usd: number };
    market_cap_percentage: { btc: number };
  };
}

interface GeckoChart {
  prices: [number, number][];
}

interface GeckoSearch {
  coins: {
    id: string;
    name: string;
    symbol: string;
    large?: string;
    market_cap_rank?: number | null;
  }[];
}

interface PaprikaTicker {
  id: string;
  name: string;
  symbol: string;
  rank: number;
  quotes: {
    USD: {
      price: number;
      percent_change_1h?: number | null;
      percent_change_24h?: number | null;
      percent_change_7d?: number | null;
      market_cap?: number | null;
      volume_24h?: number | null;
    };
  };
}

interface PaprikaGlobal {
  market_cap_usd: number;
  volume_24h_usd: number;
  bitcoin_percentage_of_market_cap: number;
}

interface PaprikaSearch {
  currencies?: { id: string; symbol: string; name: string }[];
}

interface PaprikaHistoryRow {
  timestamp: string;
  price: number;
}

interface LoreTicker {
  id: string;
  symbol: string;
  name: string;
  rank: number;
  price_usd: string;
  percent_change_24h: string;
  market_cap_usd: string;
  volume24: string;
}

interface LoreGlobal {
  coins_count: number;
  active_markets: number;
  total_mcap: string;
  total_volume: string;
  btc_d: string;
}

const chartCache = new Map<string, ChartSeries>();

export interface MarketPage {
  coins: Coin[];
  source: PriceSource;
  hasMore: boolean;
}

const pageCache = new Map<string, { at: number; page: MarketPage }>();
const pageInflight = new Map<string, Promise<MarketPage>>();
let paprikaAll: Coin[] | null = null;

function mapGeckoMarkets(rows: GeckoMarketRow[]): Coin[] {
  return rows.map((row) => ({
    id: row.id,
    rank: row.market_cap_rank ?? 0,
    name: row.name,
    symbol: row.symbol,
    image: row.image,
    price: row.current_price ?? 0,
    change1h: row.price_change_percentage_1h_in_currency ?? null,
    change24h: row.price_change_percentage_24h ?? null,
    change7d: row.price_change_percentage_7d_in_currency ?? null,
    marketCap: row.market_cap ?? 0,
    volume24h: row.total_volume ?? 0,
    sparkline7d: row.sparkline_in_7d?.price ?? [],
  }));
}

function paprikaLogo(id: string): string {
  return `https://static.coinpaprika.com/coin/${id}/logo.png`;
}

function mapPaprikaTickers(rows: PaprikaTicker[]): Coin[] {
  return rows.flatMap((row) => {
    const usd = row.quotes?.USD;
    if (!usd) return [];
    return [{
      id: row.id,
      rank: row.rank,
      name: row.name,
      symbol: row.symbol,
      image: paprikaLogo(row.id),
      price: usd.price ?? 0,
      change1h: usd.percent_change_1h ?? null,
      change24h: usd.percent_change_24h ?? null,
      change7d: usd.percent_change_7d ?? null,
      marketCap: usd.market_cap ?? 0,
      volume24h: usd.volume_24h ?? 0,
      sparkline7d: [],
    }];
  });
}

function mapLoreTickers(rows: LoreTicker[]): Coin[] {
  return rows.map((row) => ({
    id: row.id,
    rank: parseInt(String(row.rank), 10) || 0,
    name: row.name,
    symbol: row.symbol,
    image: `https://www.coinlore.com/img/${row.symbol.toLowerCase()}.png`,
    price: parseFloat(row.price_usd) || 0,
    change1h: null,
    change24h: parseFloat(row.percent_change_24h) || null,
    change7d: null,
    marketCap: parseFloat(row.market_cap_usd) || 0,
    volume24h: parseFloat(row.volume24) || 0,
    sparkline7d: [],
  }));
}

async function geckoPage(page: number): Promise<MarketPage> {
  const rows = await fetchJsonRetry<GeckoMarketRow[]>(
    `${COINGECKO}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${PAGE_SIZE}&page=${page}&sparkline=true&price_change_percentage=1h,24h,7d`,
  );
  return {
    coins: mapGeckoMarkets(rows),
    source: 'coingecko',
    hasMore: rows.length === PAGE_SIZE && page < MAX_PAGES,
  };
}

async function paprikaPage(page: number): Promise<MarketPage> {
  if (!paprikaAll) {
    const rows = await fetchJson<PaprikaTicker[]>(
      `${COINPAPRIKA}/tickers?quotes=USD`,
    );
    paprikaAll = mapPaprikaTickers([...rows].sort((a, b) => a.rank - b.rank));
  }
  const start = (page - 1) * PAGE_SIZE;
  return {
    coins: paprikaAll.slice(start, start + PAGE_SIZE),
    source: 'coinpaprika',
    hasMore: start + PAGE_SIZE < paprikaAll.length && page < MAX_PAGES,
  };
}

async function lorePage(page: number): Promise<MarketPage> {
  const start = (page - 1) * PAGE_SIZE;
  const lore = await fetchJson<{ data: LoreTicker[] }>(
    `${COINLORE}/tickers/?start=${start}&limit=${PAGE_SIZE}`,
  );
  const rows = lore.data ?? [];
  return {
    coins: mapLoreTickers(rows),
    source: 'coinlore',
    hasMore: rows.length === PAGE_SIZE && page < MAX_PAGES,
  };
}

async function loadPage(
  page: number,
  preferred?: PriceSource,
): Promise<MarketPage> {
  if (preferred === 'coingecko') return geckoPage(page);
  if (preferred === 'coinpaprika') return paprikaPage(page);
  if (preferred === 'coinlore') return lorePage(page);

  try {
    return await geckoPage(page);
  } catch {
    /* CoinGecko failed */
  }
  try {
    return await paprikaPage(page);
  } catch {
    /* CoinPaprika failed */
  }
  return lorePage(page);
}

export async function fetchMarketPage(
  page: number,
  preferred?: PriceSource,
): Promise<MarketPage> {
  const key = `${preferred ?? 'auto'}:${page}`;
  const cached = pageCache.get(key);
  if (cached && Date.now() - cached.at < MARKETS_CACHE_MS) {
    return cached.page;
  }
  let pending = pageInflight.get(key);
  if (!pending) {
    pending = loadPage(page, preferred)
      .then((result) => {
        pageCache.set(key, { at: Date.now(), page: result });
        return result;
      })
      .finally(() => {
        pageInflight.delete(key);
      });
    pageInflight.set(key, pending);
  }
  return pending;
}

function searchScore(
  coin: { name: string; symbol: string },
  query: string,
): number {
  const q = query.toLowerCase();
  const symbol = coin.symbol.toLowerCase();
  const name = coin.name.toLowerCase();
  if (symbol === q) return 100;
  if (name === q) return 90;
  if (symbol.startsWith(q)) return 70;
  if (name.startsWith(q)) return 60;
  if (name.includes(q) || symbol.includes(q)) return 40;
  return 0;
}

function coinsFromSearch(
  hits: GeckoSearch['coins'],
  priced: Map<string, GeckoMarketRow>,
): Coin[] {
  return hits.map((hit) => {
    const row = priced.get(hit.id);
    if (row) return mapGeckoMarkets([row])[0];
    return {
      id: hit.id,
      rank: hit.market_cap_rank ?? 0,
      name: hit.name,
      symbol: hit.symbol,
      image: hit.large ?? '',
      price: Number.NaN,
      change1h: null,
      change24h: null,
      change7d: null,
      marketCap: Number.NaN,
      volume24h: Number.NaN,
      sparkline7d: [],
    };
  });
}

export async function searchMarkets(
  query: string,
  source: PriceSource,
  signal?: AbortSignal,
): Promise<Coin[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  if (source === 'coingecko' || source === 'coinlore') {
    try {
      const found = await fetchJson<GeckoSearch>(
        `${COINGECKO}/search?query=${encodeURIComponent(q)}`,
        signal,
      );
      const hits = [...found.coins]
        .sort((a, b) => searchScore(b, q) - searchScore(a, q))
        .slice(0, 8);
      if (!hits.length) return [];
      const ids = hits.map((coin) => coin.id);
      let priced = new Map<string, GeckoMarketRow>();
      try {
        const rows = await fetchJson<GeckoMarketRow[]>(
          `${COINGECKO}/coins/markets?vs_currency=usd&ids=${ids.join(',')}&price_change_percentage=1h,24h,7d`,
          signal,
        );
        priced = new Map(rows.map((row) => [row.id, row]));
      } catch (err) {
        if (isAbort(err)) throw err;
        const best = ids[0];
        try {
          const rows = await fetchJson<GeckoMarketRow[]>(
            `${COINGECKO}/coins/markets?vs_currency=usd&ids=${best}&price_change_percentage=24h`,
            signal,
          );
          priced = new Map(rows.map((row) => [row.id, row]));
        } catch (inner) {
          if (isAbort(inner)) throw inner;
        }
      }
      return coinsFromSearch(hits, priced);
    } catch (err) {
      if (isAbort(err)) throw err;
    }
  }

  try {
    const found = await fetchJson<PaprikaSearch>(
      `${COINPAPRIKA}/search/?q=${encodeURIComponent(q)}&c=currencies&limit=8`,
      signal,
    );
    const hits = found.currencies ?? [];
    const tickers = (
      await Promise.allSettled(
        hits.map((hit) =>
          fetchJson<PaprikaTicker>(`${COINPAPRIKA}/tickers/${hit.id}`, signal),
        ),
      )
    ).flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    );
    return mapPaprikaTickers(tickers);
  } catch (err) {
    if (isAbort(err)) throw err;
    return [];
  }
}

export async function fetchGlobalStats(
  source: PriceSource,
): Promise<GlobalStats | null> {
  if (source === 'coingecko') {
    try {
      const json = await fetchJson<GeckoGlobal>(`${COINGECKO}/global`);
      return {
        totalMarketCap: json.data.total_market_cap.usd,
        totalVolume24h: json.data.total_volume.usd,
        btcDominance: json.data.market_cap_percentage.btc,
      };
    } catch {
      return null;
    }
  }

  if (source === 'coinpaprika') {
    try {
      const json = await fetchJson<PaprikaGlobal>(`${COINPAPRIKA}/global`);
      return {
        totalMarketCap: json.market_cap_usd,
        totalVolume24h: json.volume_24h_usd,
        btcDominance: json.bitcoin_percentage_of_market_cap,
      };
    } catch {
      return null;
    }
  }

  try {
    const g = await fetchJson<LoreGlobal[]>(`${COINLORE}/global/`);
    const row = g[0];
    if (!row) return null;
    return {
      totalMarketCap: parseFloat(row.total_mcap) || 0,
      totalVolume24h: parseFloat(row.total_volume) || 0,
      btcDominance: parseFloat(row.btc_d) || 0,
    };
  } catch {
    return null;
  }
}

export function invalidateMarketsCache(): void {
  pageCache.clear();
  paprikaAll = null;
}

function paprikaInterval(range: ChartRange): string {
  if (range === '1') return '1h';
  if (range === '7') return '6h';
  return '1d';
}

function paprikaStartDate(range: ChartRange): string {
  const d = new Date();
  const days =
    range === '1' ? 1 : range === '7' ? 7 : range === '30' ? 30 : 365;
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

async function resolvePaprikaId(
  coinId: string,
  symbol: string,
  source: PriceSource,
): Promise<string> {
  if (source === 'coinpaprika') return coinId;
  try {
    const result = await fetchJson<{
      currencies?: { id: string; symbol: string }[];
    }>(
      `${COINPAPRIKA}/search/?q=${encodeURIComponent(symbol)}&c=currencies&limit=5`,
    );
    const hits = result.currencies ?? [];
    const exact = hits.find(
      (h) => h.symbol.toLowerCase() === symbol.toLowerCase(),
    );
    return exact?.id ?? hits[0]?.id ?? coinId;
  } catch {
    return coinId;
  }
}

export async function fetchChart(
  coinId: string,
  range: ChartRange,
  source: PriceSource,
  symbol = '',
): Promise<ChartSeries> {
  const key = `${source}:${coinId}:${range}`;
  const cached = chartCache.get(key);
  if (cached) return cached;

  let points: { timestamp: number; value: number }[] = [];

  if (source === 'coingecko') {
    try {
      const json = await fetchJsonRetry<GeckoChart>(
        `${COINGECKO}/coins/${coinId}/market_chart?vs_currency=usd&days=${range}`,
      );
      points = json.prices.map(([timestamp, value]) => ({
        timestamp,
        value,
      }));
    } catch {
      /* fall through to CoinPaprika */
    }
  }

  if (points.length === 0) {
    const paprikaId = await resolvePaprikaId(coinId, symbol, source);
    const start = paprikaStartDate(range);
    const interval = paprikaInterval(range);
    try {
      const rows = await fetchJson<PaprikaHistoryRow[]>(
        `${COINPAPRIKA}/tickers/${paprikaId}/historical?start=${start}&interval=${interval}`,
      );
      points = rows.map((row) => ({
        timestamp: new Date(row.timestamp).getTime(),
        value: row.price,
      }));
    } catch {
      throw new Error('Could not load chart data');
    }
  }

  const series: ChartSeries = { points, range };
  chartCache.set(key, series);
  return series;
}

export function clearChartCacheForCoin(coinId: string): void {
  for (const key of chartCache.keys()) {
    if (key.includes(`:${coinId}:`)) chartCache.delete(key);
  }
}