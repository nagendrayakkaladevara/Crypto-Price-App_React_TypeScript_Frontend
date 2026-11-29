import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchChart } from '../lib/api';
import type { ChartRange, ChartSeries, Coin, PriceSource } from '../lib/types';
import { formatPercent, formatUsd } from '../lib/format';
import PriceChart, { CHART_RANGES } from './PriceChart';

interface CoinDetailProps {
  coin: Coin;
  source: PriceSource;
  onClose: () => void;
}

export default function CoinDetail({ coin, source, onClose }: CoinDetailProps) {
  const panelRef = useRef<HTMLElement>(null);
  const [range, setRange] = useState<ChartRange>('7');
  const [series, setSeries] = useState<ChartSeries | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchChart(coin.id, range, source, coin.symbol)
      .then((data) => {
        if (!cancelled) {
          setSeries(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load chart');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [coin.id, coin.symbol, range, source]);

  useEffect(() => {
    const restore = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusable = () =>
      panel
        ? [
            ...panel.querySelectorAll<HTMLElement>(
              'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
            ),
          ].filter((el) => !el.hasAttribute('disabled'))
        : [];
    focusable()[0]?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes = focusable();
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      restore?.focus();
    };
  }, [onClose]);

  const { high, low } = useMemo(() => {
    if (!series?.points.length) return { high: null, low: null };
    const values = series.points.map((p) => p.value);
    return { high: Math.max(...values), low: Math.min(...values) };
  }, [series]);

  const up = (coin.change24h ?? 0) >= 0;
  const rangeLabel =
    CHART_RANGES.find((item) => item.value === range)?.label ?? 'Range';

  return (
    <div
      className="detail-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <aside
        ref={panelRef}
        className="detail-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="detail-header">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={coin.image}
              alt=""
              width={40}
              height={40}
              className="rounded-full shrink-0"
            />
            <div className="min-w-0">
              <h2 id="detail-title" className="detail-title truncate">
                {coin.name}
              </h2>
              <p className="font-mono text-xs text-muted uppercase">
                {coin.symbol}
              </p>
            </div>
          </div>
          <button type="button" className="close-btn" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="detail-body">
          <p className="quote-price">{formatUsd(coin.price)}</p>
          <p
            className={`font-mono text-sm ${up ? 'text-gain' : 'text-loss'}`}
          >
            {formatPercent(coin.change24h)} (24h)
          </p>

          <dl className="detail-stats">
            <div>
              <dt>{rangeLabel} high</dt>
              <dd className="font-mono">{high != null ? formatUsd(high) : '—'}</dd>
            </div>
            <div>
              <dt>{rangeLabel} low</dt>
              <dd className="font-mono">{low != null ? formatUsd(low) : '—'}</dd>
            </div>
            <div>
              <dt>Market cap</dt>
              <dd className="font-mono">
                {formatUsd(coin.marketCap, true)}
              </dd>
            </div>
            <div>
              <dt>Volume (24h)</dt>
              <dd className="font-mono">
                {formatUsd(coin.volume24h, true)}
              </dd>
            </div>
          </dl>

          <div className="range-tabs" role="tablist" aria-label="Chart range">
            {CHART_RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                role="tab"
                aria-selected={range === r.value}
                className={`range-tab ${range === r.value ? 'range-tab-active' : ''}`}
                onClick={() => setRange(r.value)}
              >
                {r.label}
              </button>
            ))}
          </div>

          <PriceChart
            series={series}
            loading={loading}
            error={error}
            positive={up}
          />
        </div>
      </aside>
    </div>
  );
}