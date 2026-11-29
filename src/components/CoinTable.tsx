import Sparkline from './Sparkline';
import type { Coin, SortDir, SortKey } from '../lib/types';
import { formatPercent, formatUsd } from '../lib/format';

interface CoinTableProps {
  coins: Coin[];
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
  onSelect: (coin: Coin) => void;
  isWatched: (coin: Coin) => boolean;
  onToggleWatch: (coin: Coin) => void;
  emptyMessage: string;
}

const COLUMNS: {
  key: SortKey;
  label: string;
  align?: 'right';
  cellClass?: string;
}[] = [
  { key: 'rank', label: '#' },
  { key: 'name', label: 'Name' },
  { key: 'price', label: 'Price', align: 'right' },
  { key: 'change1h', label: '1h %', align: 'right' },
  { key: 'change24h', label: '24h %', align: 'right' },
  { key: 'change7d', label: '7d %', align: 'right', cellClass: 'col-md' },
  { key: 'marketCap', label: 'Mkt Cap', align: 'right', cellClass: 'col-sm' },
  { key: 'volume24h', label: 'Volume', align: 'right', cellClass: 'col-xl' },
];

function ChangeCell({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">—</span>;
  const up = value >= 0;
  return (
    <span className={up ? 'text-gain' : 'text-loss'}>{formatPercent(value)}</span>
  );
}

export default function CoinTable({
  coins,
  sortKey,
  sortDir,
  onSort,
  onSelect,
  isWatched,
  onToggleWatch,
  emptyMessage,
}: CoinTableProps) {
  if (coins.length === 0) {
    return (
      <p className="empty-table py-16 text-center text-muted font-sans text-sm">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="table-scroll">
      <table className="coin-table w-full border-collapse">
        <thead>
          <tr>
            <th className="w-8" aria-label="Watchlist" />
            {COLUMNS.map((col) => (
              <th
                key={col.key}
                className={`th-sort ${col.align === 'right' ? 'text-right' : ''} ${col.cellClass ?? ''}`}
              >
                <button
                  type="button"
                  className="sort-btn"
                  onClick={() => onSort(col.key)}
                  aria-sort={
                    sortKey === col.key
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  {col.label}
                  {sortKey === col.key && (
                    <span className="sort-arrow" aria-hidden>
                      {sortDir === 'asc' ? '↑' : '↓'}
                    </span>
                  )}
                </button>
              </th>
            ))}
            <th className="text-right col-lg">7d</th>
          </tr>
        </thead>
        <tbody>
          {coins.map((coin) => {
            const up24 = (coin.change24h ?? 0) >= 0;
            return (
              <tr
                key={coin.id}
                className="coin-row"
                tabIndex={0}
                aria-label={`Open ${coin.name}`}
                onClick={() => onSelect(coin)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelect(coin);
                  }
                }}
              >
                <td className="watch-cell">
                  <button
                    type="button"
                    className={`star-btn ${isWatched(coin) ? 'star-on' : ''}`}
                    aria-label={
                      isWatched(coin)
                        ? `Remove ${coin.name} from watchlist`
                        : `Add ${coin.name} to watchlist`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWatch(coin);
                    }}
                  >
                    ★
                  </button>
                </td>
                <td className="font-mono text-muted text-xs">{coin.rank}</td>
                <td>
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={coin.image}
                      alt=""
                      width={28}
                      height={28}
                      className="rounded-full bg-surface shrink-0"
                      loading="lazy"
                    />
                    <div className="min-w-0 text-left">
                      <span className="block font-sans font-medium truncate">
                        {coin.name}
                      </span>
                      <span className="block font-mono text-xs text-muted uppercase">
                        {coin.symbol}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="text-right font-mono tabular-nums">
                  {formatUsd(coin.price)}
                </td>
                <td className="text-right font-mono text-sm">
                  <ChangeCell value={coin.change1h} />
                </td>
                <td className="text-right font-mono text-sm">
                  <ChangeCell value={coin.change24h} />
                </td>
                <td className="text-right font-mono text-sm col-md">
                  <ChangeCell value={coin.change7d} />
                </td>
                <td className="text-right font-mono text-sm col-sm">
                  {formatUsd(coin.marketCap, true)}
                </td>
                <td className="text-right font-mono text-sm col-xl">
                  {formatUsd(coin.volume24h, true)}
                </td>
                <td className="text-right col-lg">
                  <Sparkline
                    data={coin.sparkline7d}
                    positive={up24}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}