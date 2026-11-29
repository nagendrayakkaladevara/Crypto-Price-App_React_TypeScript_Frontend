import type { Coin, SortDir, SortKey } from './types';

function finite(value: number): number {
  return Number.isFinite(value) ? value : -Infinity;
}

function compareNullableNum(a: number | null, b: number | null): number {
  const av = a ?? -Infinity;
  const bv = b ?? -Infinity;
  return finite(av) - finite(bv);
}

export function sortCoins(
  coins: Coin[],
  key: SortKey,
  dir: SortDir,
): Coin[] {
  const mult = dir === 'asc' ? 1 : -1;
  return [...coins].sort((a, b) => {
    let cmp = 0;
    switch (key) {
      case 'rank':
        cmp = a.rank - b.rank;
        break;
      case 'name':
        cmp = a.name.localeCompare(b.name);
        break;
      case 'price':
        cmp = finite(a.price) - finite(b.price);
        break;
      case 'change1h':
        cmp = compareNullableNum(a.change1h, b.change1h);
        break;
      case 'change24h':
        cmp = compareNullableNum(a.change24h, b.change24h);
        break;
      case 'change7d':
        cmp = compareNullableNum(a.change7d, b.change7d);
        break;
      case 'marketCap':
        cmp = finite(a.marketCap) - finite(b.marketCap);
        break;
      case 'volume24h':
        cmp = finite(a.volume24h) - finite(b.volume24h);
        break;
      default:
        cmp = 0;
    }
    return cmp * mult;
  });
}

export function filterCoins(coins: Coin[], query: string): Coin[] {
  const q = query.trim().toLowerCase();
  if (!q) return coins;
  return coins.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q),
  );
}