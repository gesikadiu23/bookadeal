import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, isoDate, nightsBetween, parseDate, plural, today, weekdayDate } from "../lib/format";

const monthTitle = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const firstOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`;
function addMonths(iso: string, n: number): string {
  const d = parseDate(firstOfMonth(iso));
  d.setMonth(d.getMonth() + n);
  return isoDate(d);
}
/** Same day of the month, `n` months later (clamped to the month's last day). */
function shiftMonth(iso: string, n: number): string {
  const d = parseDate(iso);
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), last));
  return isoDate(target);
}
/** Mon = 0 … Sun = 6. */
const weekdayIndex = (iso: string) => (parseDate(iso).getDay() + 6) % 7;

/** The coming Friday (or today, if it is Friday). */
function nextFriday(from: string): string {
  const offset = (4 - weekdayIndex(from) + 7) % 7;
  return addDays(from, offset);
}

function useIsNarrow() {
  const query = "(max-width: 720px)";
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

/** Close something when the user clicks outside `ref` or presses Escape. */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, onClose]);
}

/**
 * A two-month range calendar (one month on phones). Click the check-in day, then the check-out day;
 * the stay is shown as a band, previewed while hovering. Past days and stays over `maxNights` can't be picked.
 * `onChange` fires once both days are chosen.
 */
export function DateRangeCalendar({
  checkIn,
  checkOut,
  onChange,
  onDone,
  min = today(),
  maxNights = 30,
}: {
  checkIn: string;
  checkOut: string;
  onChange: (checkIn: string, checkOut: string) => void;
  onDone?: () => void;
  min?: string;
  maxNights?: number;
}) {
  const narrow = useIsNarrow();
  const months = narrow ? 1 : 2;
  const [start, setStart] = useState<string | null>(checkIn);
  const [end, setEnd] = useState<string | null>(checkOut);
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState(() => firstOfMonth(checkIn >= min ? checkIn : min));
  const [focus, setFocus] = useState(checkIn >= min ? checkIn : min);
  const gridRef = useRef<HTMLDivElement>(null);
  const keyboardMove = useRef(false);

  const picking = !!start && !end;
  const latest = picking ? addDays(start!, maxNights) : null;
  const rangeEnd = end ?? (picking && hover && hover > start! ? hover : null);
  const nights = start && rangeEnd ? nightsBetween(start, rangeEnd) : 0;

  const disabled = (iso: string) => iso < min || (picking && latest !== null && iso > latest);

  const pick = (iso: string) => {
    if (disabled(iso)) return;
    if (!start || end || iso <= start) {
      setStart(iso);
      setEnd(null);
      return;
    }
    setEnd(iso);
    onChange(start, iso);
    // Let the completed range show for a moment before the popover closes.
    if (onDone) setTimeout(onDone, 220);
  };

  const quick = (from: string, nightsCount: number) => {
    const s = from < min ? min : from;
    const e = addDays(s, nightsCount);
    setStart(s);
    setEnd(e);
    setView(firstOfMonth(s));
    onChange(s, e);
    onDone?.();
  };

  // On open, put focus on the check-in day so arrow keys work straight away.
  useEffect(() => {
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true }));
  }, []);

  // Keep the keyboard-focused day visible and focused.
  useEffect(() => {
    if (!keyboardMove.current) return;
    keyboardMove.current = false;
    const last = addMonths(view, months);
    if (focus < view) setView(firstOfMonth(focus));
    else if (focus >= last) setView(addMonths(firstOfMonth(focus), -(months - 1)));
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus());
  }, [focus, view, months]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next: string | null = null;
    if (e.key in step) next = addDays(focus, step[e.key]);
    else if (e.key === "PageUp") next = shiftMonth(focus, -1);
    else if (e.key === "PageDown") next = shiftMonth(focus, 1);
    else if (e.key === "Home") next = addDays(focus, -weekdayIndex(focus));
    else if (e.key === "End") next = addDays(focus, 6 - weekdayIndex(focus));
    if (!next) return;
    e.preventDefault();
    if (next < min) next = min;
    keyboardMove.current = true;
    setFocus(next);
    if (picking) setHover(next);
  };

  const shown = useMemo(() => Array.from({ length: months }, (_, i) => addMonths(view, i)), [view, months]);
  const canGoBack = view > firstOfMonth(min);
  const thisFriday = nextFriday(addDays(min, 0));

  return (
    <div className="drp" onMouseLeave={() => setHover(null)}>
      <div className="drp-months" ref={gridRef} onKeyDown={onKeyDown} style={{ gridTemplateColumns: `repeat(${months}, 1fr)` }}>
        {shown.map((month, mi) => (
          <div key={month} className="drp-month">
            <div className="drp-month-head">
              {mi === 0 ? (
                <button type="button" className="drp-nav" onClick={() => setView(addMonths(view, -1))} disabled={!canGoBack} aria-label="Previous month">
                  <ChevronLeft />
                </button>
              ) : (
                <span className="drp-nav-spacer" />
              )}
              <h4 aria-live="polite">{monthTitle.format(parseDate(month))}</h4>
              {mi === months - 1 ? (
                <button type="button" className="drp-nav" onClick={() => setView(addMonths(view, 1))} aria-label="Next month">
                  <ChevronRight />
                </button>
              ) : (
                <span className="drp-nav-spacer" />
              )}
            </div>
            <div className="drp-grid" role="grid" aria-label={monthTitle.format(parseDate(month))}>
              {WEEKDAYS.map((w) => (
                <span key={w} className="drp-dow" aria-hidden>
                  {w}
                </span>
              ))}
              {Array.from({ length: weekdayIndex(month) }, (_, i) => (
                <span key={`blank-${i}`} />
              ))}
              {Array.from({ length: new Date(parseDate(month).getFullYear(), parseDate(month).getMonth() + 1, 0).getDate() }, (_, i) => {
                const iso = addDays(month, i);
                const isStart = iso === start;
                const isEnd = iso === rangeEnd;
                const inRange = !!start && !!rangeEnd && iso > start && iso < rangeEnd;
                const cls = [
                  "drp-cell",
                  inRange && "in-range",
                  isStart && rangeEnd && "range-start",
                  isEnd && start && "range-end",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <span key={iso} className={cls} role="gridcell" aria-selected={isStart || isEnd || inRange}>
                    <button
                      type="button"
                      data-date={iso}
                      className={`drp-day${isStart || isEnd ? " selected" : ""}${iso === today() ? " today" : ""}`}
                      disabled={disabled(iso)}
                      tabIndex={iso === focus ? 0 : -1}
                      aria-label={`${dayLabel.format(parseDate(iso))}${isStart ? ", check-in" : ""}${isEnd ? ", check-out" : ""}`}
                      onClick={() => {
                        setFocus(iso);
                        pick(iso);
                      }}
                      onMouseEnter={() => picking && setHover(iso)}
                      onFocus={() => setFocus(iso)}
                    >
                      {i + 1}
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="drp-foot">
        <div className="drp-summary" aria-live="polite">
          {start ? (
            <>
              <span className={`drp-pill${!end ? " active" : ""}`}>
                <small>Check-in</small>
                {weekdayDate(start)}
              </span>
              <ArrowRight size={16} className="muted" />
              <span className={`drp-pill${picking ? " active" : ""}`}>
                <small>Check-out</small>
                {rangeEnd ? weekdayDate(rangeEnd) : "Choose a day"}
              </span>
              {nights > 0 && <b className="drp-nights">{plural(nights, "night")}</b>}
            </>
          ) : (
            <span className="muted">Choose your check-in day</span>
          )}
        </div>
        <div className="drp-quick">
          <button type="button" className="chip chip-toggle" onClick={() => quick(thisFriday, 2)}>
            This weekend
          </button>
          <button type="button" className="chip chip-toggle" onClick={() => quick(addDays(thisFriday, 7), 2)}>
            Next weekend
          </button>
          <button type="button" className="chip chip-toggle" onClick={() => quick(start ?? addDays(min, 1), 7)}>
            A week
          </button>
          {onDone && (
            <button type="button" className="btn btn-primary btn-sm" disabled={!end} onClick={onDone}>
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
