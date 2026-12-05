import { useState } from 'react';
import type { DayWords } from '@wb/core/shared';

const W = 560;
const H = 180;
const PAD = { top: 12, right: 8, bottom: 22, left: 40 };

function shortDate(date: string) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Round up to a friendly axis maximum (1, 2 or 5 times a power of ten). */
export function niceMax(n: number): number {
  if (n <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}

/**
 * Words written per day: one series of bars with the daily goal as a reference line.
 * Hovering (or focusing) a bar shows its exact value; a table carries the same data for
 * screen readers.
 */
export function WordsChart({ days, goal }: { days: DayWords[]; goal: number | null }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(goal ?? 0, ...days.map((d) => d.words)) * 1.05);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / days.length;
  const gap = 2;
  const barW = Math.max(2, slot - gap);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const hovered = active !== null ? days[active] : null;

  return (
    <figure className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`Words written per day for the last ${days.length} days`}
      >
        {/* Recessive grid: baseline and top value only */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(0)}
          y2={y(0)}
          stroke="var(--wb-line-strong)"
          strokeWidth="1"
        />
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(max)}
          y2={y(max)}
          stroke="var(--wb-line)"
          strokeWidth="1"
        />
        <text
          x={PAD.left - 6}
          y={y(0)}
          textAnchor="end"
          dominantBaseline="middle"
          className="fill-muted text-[10px]"
        >
          0
        </text>
        <text
          x={PAD.left - 6}
          y={y(max)}
          textAnchor="end"
          dominantBaseline="middle"
          className="fill-muted text-[10px]"
        >
          {max.toLocaleString()}
        </text>

        {days.map((d, i) => {
          const x = PAD.left + i * slot + gap / 2;
          const h = Math.max(0, y(0) - y(d.words));
          const r = Math.min(4, barW / 2, h);
          return (
            <g key={d.date}>
              {h > 0 && (
                // Rounded top, square base anchored to the baseline.
                <path
                  d={`M${x},${y(0)} V${y(d.words) + r} Q${x},${y(d.words)} ${x + r},${y(d.words)} H${x + barW - r} Q${x + barW},${y(d.words)} ${x + barW},${y(d.words) + r} V${y(0)} Z`}
                  fill="var(--wb-accent)"
                  opacity={active === null || active === i ? 1 : 0.55}
                />
              )}
              {/* Hit target: the full column, larger than the bar */}
              <rect
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={innerH}
                fill="transparent"
                tabIndex={0}
                aria-label={`${shortDate(d.date)}: ${d.words.toLocaleString()} words`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
            </g>
          );
        })}

        {goal && goal <= max && (
          <g aria-hidden>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(goal)}
              y2={y(goal)}
              stroke="var(--wb-muted)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text
              x={W - PAD.right}
              y={y(goal) - 4}
              textAnchor="end"
              className="fill-muted text-[10px]"
            >
              Goal {goal.toLocaleString()}
            </text>
          </g>
        )}

        {[0, Math.floor(days.length / 2), days.length - 1].map((i) => (
          <text
            key={i}
            x={PAD.left + i * slot + slot / 2}
            y={H - 6}
            textAnchor={i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle'}
            className="fill-muted text-[10px]"
          >
            {days[i] && shortDate(days[i].date)}
          </text>
        ))}
      </svg>

      {hovered && active !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-control border bg-raised px-2 py-1 text-xs whitespace-nowrap shadow-pop"
          style={{ left: `${((PAD.left + active * slot + slot / 2) / W) * 100}%`, top: 0 }}
        >
          <div className="text-muted">{shortDate(hovered.date)}</div>
          <div className="font-medium tabular-nums">{hovered.words.toLocaleString()} words</div>
        </div>
      )}

      <table className="sr-only">
        <caption>Words written per day</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Words</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <td>{shortDate(d.date)}</td>
              <td>{d.words}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
