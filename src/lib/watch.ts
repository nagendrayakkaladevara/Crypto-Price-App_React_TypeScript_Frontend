export function watchKey(coin: { symbol: string; name: string }): string {
  return `${coin.symbol.trim().toLowerCase()}|${coin.name.trim().toLowerCase()}`;
}
