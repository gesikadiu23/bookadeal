import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Lock, RotateCcw, Tag, Unlock, X } from "lucide-react";
import { api } from "../../lib/api";
import { addDays, dateRange, isoDate, money, nightsBetween, parseDate, plural, today } from "../../lib/format";
import type { CalendarDay, CalendarUpdate } from "../../lib/types";
import { useAction, useAsync } from "../../lib/useAsync";
import { ErrorNote, Loading, useToast } from "../../components/ui";
import { NumberField } from "./NumberField";

const monthTitle = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function monthStart(offset: number): string {
  const d = new Date();
  return isoDate(new Date(d.getFullYear(), d.getMonth() + offset, 1));
}

/**
 * Two months of nightly prices, closures and occupancy. Click a first and a last night to select a range,
 * then set a price, go back to the base price, or close / open those nights.
 */
export function AvailabilityCalendar({ propertyId, roomTypeId, basePrice }: { propertyId: number; roomTypeId: number; basePrice: number }) {
  const [offset, setOffset] = useState(0);
  const from = monthStart(offset);
  const to = monthStart(offset + 2);
  const days = useAsync(
    () => api.get<CalendarDay[]>(`/api/owner/properties/${propertyId}/calendar`, { roomTypeId, from, to }),
    [propertyId, roomTypeId, from, to],
  );
  const byDate = useMemo(() => new Map((days.data ?? []).map((d) => [d.date, d])), [days.data]);

  const [start, setStart] = useState<string>();
  const [end, setEnd] = useState<string>();
  const [hover, setHover] = useState<string>();
  const [price, setPrice] = useState(basePrice);
  const { busy, error, run } = useAction();
  const toast = useToast();
  const t = today();

  const rangeEnd = end ?? (start && hover && hover >= start ? hover : undefined);
  const inRange = (d: string) => !!start && d >= start && d <= (rangeEnd ?? start);
  const selected = start && end ? { from: start, to: end } : undefined;

  const pick = (d: string) => {
    if (d < t) return;
    if (!start || end) {
      setStart(d);
      setEnd(undefined);
    } else if (d < start) {
      setStart(d);
    } else {
      setEnd(d);
      const first = byDate.get(start);
      if (first) setPrice(first.price);
    }
  };
  const clear = () => {
    setStart(undefined);
    setEnd(undefined);
  };

  const apply = async (change: Omit<CalendarUpdate, "from" | "to" | "roomTypeId">, message: string) => {
    if (!selected) return;
    const ok = await run(async () => {
      await api.put(`/api/owner/properties/${propertyId}/calendar`, { ...selected, ...change, roomTypeId });
      return true;
    });
    if (ok) {
      toast(message);
      clear();
      days.reload();
    }
  };

  const months = [0, 1].map((m) => {
    const first = parseDate(monthStart(offset + m));
    const lead = (first.getDay() + 6) % 7; // Monday first
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let i = 0; i < count; i++) cells.push(addDays(isoDate(first), i));
    return { title: monthTitle.format(first), cells };
  });

  const nights = selected ? nightsBetween(selected.from, selected.to) + 1 : 0;

  return (
    <div className="own-cal">
      <div className="own-cal-head">
        <button className="btn btn-sm btn-subtle btn-icon" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0} aria-label="Previous month">
          <ChevronLeft />
        </button>
        <button className="btn btn-sm btn-subtle btn-icon" onClick={() => setOffset((o) => Math.min(10, o + 1))} aria-label="Next month">
          <ChevronRight />
        </button>
        <span className="spacer" />
        <span className="own-cal-legend">
          <i className="lg-override" /> Custom price
          <i className="lg-closed" /> Closed
          <i className="lg-full" /> Fully booked
        </span>
      </div>

      <ErrorNote message={days.error} onRetry={days.reload} />
      {days.loading && !days.data ? (
        <Loading />
      ) : (
        <div className={`own-cal-months${days.loading ? " is-loading" : ""}`} onMouseLeave={() => setHover(undefined)}>
          {months.map((m) => (
            <div key={m.title} className="own-cal-month">
              <h4>{m.title}</h4>
              <div className="own-cal-grid">
                {WEEKDAYS.map((w) => (
                  <span key={w} className="own-cal-wd">
                    {w}
                  </span>
                ))}
                {m.cells.map((d, i) => {
                  if (!d) return <span key={`e${i}`} />;
                  const day = byDate.get(d);
                  const past = d < t;
                  const full = !!day && day.bookedRooms >= day.units;
                  const cls = [
                    "own-cal-day",
                    past && "past",
                    day?.isOverride && "override",
                    day?.closed && "closed",
                    full && "full",
                    inRange(d) && "sel",
                    d === start && "sel-start",
                    d === (rangeEnd ?? start) && "sel-end",
                    d === t && "today",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <button
                      key={d}
                      type="button"
                      className={cls}
                      disabled={past}
                      onClick={() => pick(d)}
                      onMouseEnter={() => setHover(d)}
                      title={day ? `${money(day.price)} · ${day.bookedRooms}/${day.units} booked${day.closed ? " · closed" : ""}` : undefined}
                    >
                      <span className="n">{parseDate(d).getDate()}</span>
                      {day && !past && (
                        <>
                          <span className="p">{day.closed ? "Closed" : money(day.price)}</span>
                          {day.bookedRooms > 0 && (
                            <span className="b">
                              {day.bookedRooms}/{day.units}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className={`own-cal-panel${selected ? " open" : ""}`}>
        {!selected ? (
          <p className="small muted">
            {start ? "Now click the last night of the range." : "Click the first night, then the last night, to change prices or close dates."}
          </p>
        ) : (
          <div className="stack" style={{ ["--gap" as string]: "12px" }}>
            <div className="row">
              <b>
                {dateRange(selected.from, addDays(selected.to, 1))} · {plural(nights, "night")}
              </b>
              <span className="spacer" />
              <button className="btn btn-sm btn-subtle" onClick={clear}>
                <X /> Clear
              </button>
            </div>
            <div className="row wrap">
              <div style={{ width: 140 }}>
                <NumberField value={price} onChange={setPrice} min={1} prefix="€" ariaLabel="Price per night" />
              </div>
              <button
                className="btn btn-primary btn-sm"
                disabled={busy || !(price > 0)}
                onClick={() => apply({ price, resetPrice: false, closed: null }, `Price set to ${money(price)} for ${plural(nights, "night")}.`)}
              >
                <Tag /> Set price
              </button>
              <button
                className="btn btn-sm"
                disabled={busy}
                onClick={() => apply({ price: null, resetPrice: true, closed: null }, "Back to your base price.")}
              >
                <RotateCcw /> Base price
              </button>
              <span className="spacer" />
              <button
                className="btn btn-sm btn-danger"
                disabled={busy}
                onClick={() => apply({ price: null, resetPrice: false, closed: true }, `${plural(nights, "night")} closed.`)}
              >
                <Lock /> Close
              </button>
              <button
                className="btn btn-sm"
                disabled={busy}
                onClick={() => apply({ price: null, resetPrice: false, closed: false }, `${plural(nights, "night")} open for booking.`)}
              >
                <Unlock /> Open
              </button>
            </div>
            <p className="hint">Your deal tiers apply to these prices too, night by night.</p>
            <ErrorNote message={error} />
          </div>
        )}
      </div>
    </div>
  );
}
