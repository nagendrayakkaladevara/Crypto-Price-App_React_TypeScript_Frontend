import type { GlobalStats } from './types';

const usdCompact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
});

function priceMaxDecimals(price: number): number {
  if (price >= 1000) return 2;
  if (price >= 1) return 2;
  if (price >= 0.01) return 4;
  return 6;
}

export function formatUsd(price: number, compact = false): string {
  if (!Number.isFinite(price)) return '—';
  if (compact && Math.abs(price) >= 1_000) {
    return usdCompact.format(price);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: priceMaxDecimals(price),
  }).format(price);
}

export function formatPercent(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function formatTime(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

export function isValidGlobalStats(
  stats: GlobalStats | null,
): stats is GlobalStats {
  if (!stats) return false;
  return (
    Number.isFinite(stats.totalMarketCap) &&
    stats.totalMarketCap > 0 &&
    Number.isFinite(stats.totalVolume24h) &&
    stats.totalVolume24h >= 0 &&
    Number.isFinite(stats.btcDominance) &&
    stats.btcDominance > 0
  );
}

export function formatChartDate(timestamp: number, range: string): string {
  const d = new Date(timestamp);
  if (range === '1') {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: range === '365' ? 'numeric' : undefined,
  }).format(d);
}