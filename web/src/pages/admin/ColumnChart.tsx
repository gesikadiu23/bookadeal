import { useLayoutEffect, useRef, useState } from "react";
import { money } from "../../lib/format";
import { compactCount, compactMoney } from "./adminShared";

export interface ColumnPoint {
  key: string;
  /** Short label under the column and in the tooltip, e.g. "4 Dec". */
  label: string;
  value: number;
}

const M = { top: 22, right: 8, bottom: 28, left: 52 };

/** Clean tick values from 0 to at least `max`, about `count` steps. */
function niceTicks(max: number, count: number, integer: boolean): number[] {
  if (max <= 0) return [0, integer ? 1 : 100];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const r = raw / mag;
  let step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  if (integer) step = Math.max(1, Math.round(step));
  const ticks: number[] = [];
  for (let v = 0; v < max + step * 0.0001; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/** Column path: square at the baseline, 4px rounded data-end. */
function columnPath(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, h, w / 2);
  const b = y + h;
  return `M${x},${b}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${b}Z`;
}

/**
 * Single-series column chart, hand-built SVG. One hue (Teams brand), hairline grid,
 * only the peak is labelled, every column has a hover/focus tooltip.
 */
export function ColumnChart({
  data,
  kind,
  ariaLabel,
  height = 240,
  dimmed = false,
}: {
  data: ColumnPoint[];
  kind: "money" | "count";
  ariaLabel: string;
  height?: number;
  dimmed?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = Math.max(0, ...data.map((d) => d.value));
  const ticks = niceTicks(max, 4, kind === "count");
  const top = ticks[ticks.length - 1];
  const compactAxis = top >= 10_000;
  const fmtTick = (v: number) =>
    kind === "money"
      ? compactAxis
        ? `€${Math.round(v / 1000)}K`
        : `€${Math.round(v).toLocaleString("en-IE")}`
      : compactAxis
        ? `${Math.round(v / 1000)}K`
        : Math.round(v).toLocaleString("en-IE");
  const fmtValue = (v: number) => (kind === "money" ? compactMoney(v) : compactCount(v));

  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.min(24, Math.max(2, band * 0.62));
  const y = (v: number) => M.top + plotH - (v / top) * plotH;
  const cx = (i: number) => M.left + band * i + band / 2;
  const peak = data.reduce((best, d, i) => (d.value > (data[best]?.value ?? -1) ? i : best), 0);
  const labelEvery = Math.max(1, Math.round(data.length / 6));

  const hovered = hover !== null ? data[hover] : undefined;
  const tipLeft = hover !== null ? Math.min(Math.max(cx(hover), 64), Math.max(64, width - 64)) : 0;

  return (
    <div ref={ref} className={`column-chart${dimmed ? " is-loading" : ""}`} onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          {ticks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? "baseline" : "grid-line"} x1={M.left} x2={width - M.right} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} />
              <text className="tick" x={M.left - 10} y={y(t)} dy="0.32em" textAnchor="end">
                {fmtTick(t)}
              </text>
            </g>
          ))}

          {data.map((d, i) => {
            const h = (d.value / top) * plotH;
            return h > 0 ? (
              <path key={d.key} className={`column${hover === i ? " is-hover" : ""}`} d={columnPath(cx(i) - barW / 2, y(d.value), barW, h)} />
            ) : null;
          })}

          {max > 0 && hover === null && (
            <text className="peak-label" x={cx(peak)} y={y(data[peak].value) - 7} textAnchor="middle">
              {fmtValue(data[peak].value)}
            </text>
          )}

          {data.map((d, i) =>
            (data.length - 1 - i) % labelEvery === 0 ? (
              <text key={d.key} className="tick" x={cx(i)} y={height - 8} textAnchor="middle">
                {d.label}
              </text>
            ) : null,
          )}

          {/* Hit targets: the whole band, full height, bigger than the column. */}
          {data.map((d, i) => (
            <rect
              key={d.key}
              className="hit"
              x={M.left + band * i}
              y={M.top}
              width={band}
              height={plotH}
              tabIndex={0}
              aria-label={`${d.label}: ${fmtValue(d.value)}`}
              onPointerEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            />
          ))}
        </svg>
      )}

      {hovered && hover !== null && (
        <div className="chart-tip" style={{ left: tipLeft, top: Math.max(y(hovered.value), M.top) }}>
          <b>{kind === "money" ? money(hovered.value) : `${hovered.value.toLocaleString("en-IE")} ${hovered.value === 1 ? "booking" : "bookings"}`}</b>
          <span>
            <i className="tip-key" />
            {hovered.label}
          </span>
        </div>
      )}
    </div>
  );
}
