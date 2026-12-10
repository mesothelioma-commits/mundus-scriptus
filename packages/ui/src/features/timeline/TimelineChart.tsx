import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { formatRange, yearLength, type CalendarDef, type Entry } from '@wb/core/shared';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { axisTicks, layoutLanes } from './layout';
import { usePinchZoom } from '@/lib/usePinchZoom';

const ROW = 44; // px per stacked row inside a lane
const LANE_PAD = 12;
const AXIS = 32;
const LABEL_W = 132; // lane name column
const RIGHT_ROOM = 170; // space after the last event for its label

/**
 * Events on a horizontal time axis, one band per lane. Ctrl+wheel or the buttons zoom;
 * the view scrolls sideways. Every event is a button, reachable by keyboard.
 */
export function TimelineChart({
  calendar,
  events,
  laneOrder,
  selected,
  onSelect,
}: {
  calendar: CalendarDef;
  events: Entry[];
  laneOrder: string[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [zoom, setZoom] = useState<number | null>(null); // px per day; null = fit

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Range of the dated events, padded so edge events aren't cut off.
  const range = useMemo(() => {
    const fit = layoutLanes(calendar, events, 1);
    const all = fit.flatMap((l) => l.events);
    if (!all.length) return null;
    const min = Math.min(...all.map((e) => e.from));
    const max = Math.max(...all.map((e) => e.to));
    const pad = Math.max(yearLength(calendar) / 4, (max - min) * 0.06);
    return { from: Math.floor(min - pad), to: Math.ceil(max + pad) };
  }, [calendar, events]);

  const span = range ? range.to - range.from + 1 : 1;
  const fitZoom = Math.max(0.0005, (width - LABEL_W - RIGHT_ROOM) / span);
  const pxPerDay = zoom ?? fitZoom;
  const lanes = useMemo(
    () => layoutLanes(calendar, events, pxPerDay, laneOrder),
    [calendar, events, pxPerDay, laneOrder],
  );
  const ticks = useMemo(
    () => (range ? axisTicks(calendar, range.from, range.to, pxPerDay) : []),
    [calendar, range, pxPerDay],
  );

  // A fitted view always starts at the beginning, even after the panel resizes it.
  useEffect(() => {
    if (zoom === null && scroller.current) scroller.current.scrollLeft = 0;
  }, [zoom, width]);

  const zoomBy = (factor: number) => {
    const el = scroller.current;
    const center = el ? (el.scrollLeft + el.clientWidth / 2 - LABEL_W) / pxPerDay : 0;
    const next = Math.min(200, Math.max(fitZoom / 2, pxPerDay * factor));
    setZoom(next);
    requestAnimationFrame(() => {
      if (el) el.scrollLeft = center * next - el.clientWidth / 2 + LABEL_W;
    });
  };

  // Two fingers pinch to zoom on touch screens.
  usePinchZoom(scroller, (f) => zoomBy(f));

  // Ctrl/Cmd + wheel zooms, like maps and design tools.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.25 : 0.8);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  if (!range) return null;
  const x = (day: number) => LABEL_W + (day - range.from) * pxPerDay;
  const contentWidth = LABEL_W + span * pxPerDay + RIGHT_ROOM;
  const laneHeight = (rows: number) => rows * ROW + LANE_PAD * 2;
  const laneTops = lanes.map(
    (_, i) => AXIS + lanes.slice(0, i).reduce((n, l) => n + laneHeight(l.rows), 0),
  );
  const height = AXIS + lanes.reduce((n, l) => n + laneHeight(l.rows), 0);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="absolute top-2 right-3 z-20 flex gap-1 rounded-control border bg-raised p-0.5 shadow-pop">
        <Button variant="quiet" size="icon-sm" aria-label="Zoom in" onClick={() => zoomBy(1.5)}>
          <ZoomIn className="size-4" />
        </Button>
        <Button
          variant="quiet"
          size="icon-sm"
          aria-label="Zoom out"
          onClick={() => zoomBy(1 / 1.5)}
        >
          <ZoomOut className="size-4" />
        </Button>
        <Button
          variant="quiet"
          size="icon-sm"
          aria-label="Fit everything"
          onClick={() => setZoom(null)}
        >
          <Maximize2 className="size-4" />
        </Button>
      </div>
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-auto"
        data-pan-zoom
        role="region"
        aria-label="Timeline"
        tabIndex={0}
      >
        <div className="relative" style={{ width: Math.max(contentWidth, width), height }}>
          {/* Lane bands and names */}
          {lanes.map((l, i) => (
            <div
              key={l.name}
              className={cn('absolute right-0 left-0 border-b', i % 2 === 1 && 'bg-panel/40')}
              style={{ top: laneTops[i], height: l.rows * ROW + LANE_PAD * 2 }}
            >
              <div
                className="sticky left-0 z-10 flex h-full w-[var(--lane-w)] items-start bg-surface/90 px-3 pt-3 font-medium backdrop-blur"
                style={{ ['--lane-w' as string]: `${LABEL_W - 8}px` }}
              >
                <span className="truncate">{l.name}</span>
              </div>
            </div>
          ))}

          {/* Axis */}
          <div
            className="sticky top-0 z-10 h-[32px] border-b bg-surface/95 backdrop-blur"
            style={{ width: Math.max(contentWidth, width) }}
          >
            {ticks.map((t) => (
              <span
                key={t.day}
                className={cn(
                  'absolute top-2 text-xs whitespace-nowrap tabular-nums',
                  t.major ? 'text-ink' : 'text-muted',
                )}
                style={{ left: x(t.day) + 4 }}
              >
                {t.label}
              </span>
            ))}
          </div>
          {ticks.map((t) => (
            <div
              key={`g${t.day}`}
              aria-hidden
              className={cn('absolute bottom-0 w-px', t.major ? 'bg-line-strong/60' : 'bg-line')}
              style={{ left: x(t.day), top: AXIS }}
            />
          ))}

          {/* Events */}
          {lanes.map((l, li) =>
            l.events.map((e) => {
              const left = x(e.from);
              const barW = Math.max(2, (e.to - e.from + 1) * pxPerDay);
              const point = barW < 10;
              // Short bars label to their right like points; long bars carry the label underneath.
              const labelBelow = !point && barW >= 90;
              const isSel = e.entry.id === selected;
              const when = formatRange(calendar, e.data.start, e.data.end, e.data.precision);
              return (
                <button
                  key={e.entry.id}
                  type="button"
                  onClick={() => onSelect(e.entry.id)}
                  aria-pressed={isSel}
                  aria-label={`${e.entry.name}, ${when}`}
                  title={`${e.entry.name}\n${when}`}
                  className="group absolute flex items-center gap-1.5 text-left"
                  style={{
                    left: point ? left - 6 : left,
                    top: laneTops[li]! + LANE_PAD + e.row * ROW + 6,
                  }}
                >
                  {point ? (
                    <span
                      aria-hidden
                      className={cn(
                        'size-3 shrink-0 rotate-45 rounded-[2px] border-2 border-accent bg-surface',
                        isSel && 'bg-accent',
                        (e.data.significance === 'Major' ||
                          e.data.significance === 'World-changing') &&
                          'size-3.5',
                      )}
                    />
                  ) : (
                    <span
                      aria-hidden
                      className={cn(
                        'block h-3 shrink-0 rounded-full bg-accent/70 group-hover:bg-accent',
                        isSel && 'bg-accent outline-2 outline-offset-2 outline-accent',
                      )}
                      style={{ width: barW }}
                    />
                  )}
                  <span
                    className={cn(
                      'max-w-[16rem] truncate rounded-control px-1 text-sm whitespace-nowrap',
                      labelBelow && 'absolute top-3.5 left-0',
                      isSel
                        ? 'bg-accent-soft font-medium text-ink'
                        : 'text-ink group-hover:bg-accent-soft',
                      (e.data.significance === 'Major' ||
                        e.data.significance === 'World-changing') &&
                        'font-medium',
                    )}
                  >
                    {e.entry.name}
                  </span>
                </button>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}
