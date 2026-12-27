import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatKz } from '../utils/format';
import { computePriceTrend } from '../utils/media';

interface PriceChangeTagProps {
  currentPriceKz: number;
  previousPriceKz?: number;
  compact?: boolean;
  inverted?: boolean;
  showPrevious?: boolean;
}

/**
 * Unboxed typographic price-movement indicator (Zero-Pill & accessible icon+text pairing).
 * Clearly informs buyers whenever an organizer or seller lowered or raised the ticket price.
 */
export function PriceChangeTag({
  currentPriceKz,
  previousPriceKz,
  compact = false,
  inverted = false,
  showPrevious = true,
}: PriceChangeTagProps) {
  const trend = computePriceTrend(currentPriceKz, previousPriceKz);
  if (!trend) return null;

  const isDown = trend.direction === 'down';

  const colorClass = isDown
    ? inverted
      ? 'text-[#4ADE80]'
      : 'text-[#15803D] dark:text-[#4ADE80]'
    : inverted
      ? 'text-[#FF8547]'
      : 'text-[#FF5A00]';

  const prevClass = inverted
    ? 'text-white/50'
    : 'text-[#94A3B8] dark:text-[#64748B]';

  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold tabular-nums">
      <span className={`inline-flex items-center gap-1 ${colorClass}`}>
        {isDown ? (
          <TrendingDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
        ) : (
          <TrendingUp className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
        )}
        <span>
          {isDown
            ? compact
              ? `Baixou -${trend.pct}%`
              : `Preço baixou ${trend.pct}%`
            : compact
              ? `Subiu +${trend.pct}%`
              : `Preço subiu ${trend.pct}%`}
        </span>
      </span>

      {showPrevious && (
        <span className={`font-mono line-through font-normal ${prevClass}`}>
          {formatKz(trend.previousPriceKz)}
        </span>
      )}
    </span>
  );
}
