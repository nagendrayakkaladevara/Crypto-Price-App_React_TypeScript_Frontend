export type PriceSource = 'coingecko' | 'coinpaprika' | 'coinlore';

export interface Coin {
  id: string;
  rank: number;
  name: string;
  symbol: string;
  image: string;
  price: number;
  change1h: number | null;
  change24h: number | null;
  change7d: number | null;
  marketCap: number;
  volume24h: number;
  sparkline7d: number[];
}

export interface GlobalStats {
  totalMarketCap: number;
  totalVolume24h: number;
  btcDominance: number;
}

export interface PricePoint {
  timestamp: number;
  value: number;
}

export type ChartRange = '1' | '7' | '30' | '365';

export interface ChartSeries {
  points: PricePoint[];
  range: ChartRange;
}

export type SortKey =
  | 'rank'
  | 'name'
  | 'price'
  | 'change1h'
  | 'change24h'
  | 'change7d'
  | 'marketCap'
  | 'volume24h';

export type SortDir = 'asc' | 'desc';