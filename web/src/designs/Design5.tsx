// Design 5, "Glass": frosted glass over an Ionian dusk, a serif voice, and one slider for the budget.
// The slider's thumb turns into a clear glass lens while you drag it, the headline rewrites itself as you
// go, and the low sun behind the glass rises a little as the budget climbs.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router";
import { CalendarDays, ChevronLeft, ChevronRight, Minus, Plus, RotateCw, Send } from "lucide-react";
import "@fontsource/instrument-serif";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource-variable/instrument-sans";
import { addDays, dateRange, today } from "../lib/format";
import type { Destination } from "../lib/types";
import { euros, photo, useShowcase, type ShowcaseHidden, type ShowcaseSearch, type ShowcaseStay } from "./showcase";
import "./design5.css";

const STEP = 10;
const MIN_PER_NIGHT = 40;
const MAX_PER_NIGHT = 250;
const DEBOUNCE_MS = 400;

const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen"];
const numberWord = (n: number) => words[n] ?? String(n);
const nightsPhrase = (n: number) => `${numberWord(n)} ${n === 1 ? "night" : "nights"}`;
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The slider spans €40–€250 a night for the stay's length, widened if the budget sits outside that. */
function budgetRange(nights: number, budget: number) {
  const n = Math.max(1, nights);
  return {
    min: Math.min(MIN_PER_NIGHT * n, Math.floor(budget / STEP) * STEP),
    max: Math.max(MAX_PER_NIGHT * n, Math.ceil(budget / STEP) * STEP),
  };
}

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A failed load can be retried: the page remounts with the same search. */
export default function Design5() {
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState<ShowcaseSearch>();
  return (
    <Glass
      key={attempt}
      initial={saved}
      onRetry={(s) => {
        setSaved(s);
        setAttempt((a) => a + 1);
      }}
    />
  );
}

function Glass({ initial, onRetry }: { initial?: ShowcaseSearch; onRetry: (s: ShowcaseSearch) => void }) {
  const { search, update, nights, destinations, deals, hidden, browse, loading, error, resultsHref } = useShowcase(initial);

  // While the slider moves, the headline follows a local draft; the search runs once it rests.
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const budget = draft ?? search.budget;
  const { min, max } = budgetRange(nights, budget);
  const fraction = max > min ? (budget - min) / (max - min) : 0;
  const pending = draft !== null && draft !== search.budget;
  const busy = pending || loading;

  const slide = (value: number) => {
    setDraft(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      update({ budget: value });
      setDraft(null);
    }, DEBOUNCE_MS);
  };

  const setBudgetNow = (value: number) => {
    window.clearTimeout(timer.current);
    setDraft(null);
    update({ budget: value });
  };

  /** Changing the length keeps the nightly budget, rounded to the slider's step. */
  const setNights = (n: number) => {
    const perNight = budget / Math.max(1, nights);
    const next = budgetRange(n, perNight * n);
    const value = Math.min(next.max, Math.max(next.min, Math.round((perNight * n) / STEP) * STEP));
    window.clearTimeout(timer.current);
    setDraft(null);
    update({ checkOut: addDays(search.checkIn, n), budget: value });
  };

  const city = search.city || "Albania";
  const destination = destinations.find((d) => d.city === search.city);
  const ground = destination ? photo(destination.gallery[0] ?? destination.image ?? undefined, 2000) : "";
  const perNight = budget / Math.max(1, nights);
  const perNightText = Number.isInteger(perNight) ? `${euros(perNight)} a night` : `About ${euros(Math.round(perNight))} a night`;
  const instantCount = deals.filter((d) => d.instant).length;

  return (
    <div className="d5" style={{ "--sun": fraction.toFixed(3) } as CSSProperties}>
      <div className="d5-ground" aria-hidden="true">
        {ground && <img key={ground} src={ground} alt="" />}
        <div className="d5-tint" />
        <div className="d5-shade" />
        <div className="d5-sun" />
      </div>

      <header className="d5-top">
        <Link to="/" className="d5-mark">
          bookadeal
        </Link>
        <Trip search={search} nights={nights} onNights={setNights} onChange={update} />
      </header>

      <main>
        <section className="d5-hero" aria-labelledby="d5-headline">
          <h1 id="d5-headline" className="d5-headline">
            <span>
              {capitalise(nightsPhrase(nights))} in {city}
            </span>
            <span>for {euros(budget)}</span>
          </h1>
          <p className="d5-sub">
            {perNightText}, for {plural(search.guests, "guest", "guests")}.
          </p>
          <BudgetSlider value={budget} min={min} max={max} nights={nights} onChange={slide} />
        </section>

        <section className="d5-results" aria-label="Stays at your budget">
          <Results
            city={city}
            nights={nights}
            budget={search.budget}
            deals={deals}
            hidden={hidden}
            browse={browse}
            instantCount={instantCount}
            busy={busy}
            error={error}
            resultsHref={resultsHref}
            onRetry={() => onRetry(search)}
            onBudget={setBudgetNow}
          />
        </section>
      </main>

      {destinations.length > 0 && <Dock destinations={destinations} current={search.city} onPick={(c) => update({ city: c })} />}
    </div>
  );
}

function BudgetSlider({ value, min, max, nights, onChange }: { value: number; min: number; max: number; nights: number; onChange: (v: number) => void }) {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const end = () => setDragging(false);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [dragging]);

  const fraction = max > min ? (value - min) / (max - min) : 0;

  return (
    <div className="d5-budget">
      <div className={dragging ? "d5-slider is-dragging" : "d5-slider"} style={{ "--f": fraction.toFixed(4) } as CSSProperties}>
        <input
          className="d5-range"
          type="range"
          min={min}
          max={max}
          step={STEP}
          value={value}
          aria-label="Budget for the whole stay"
          aria-valuetext={`${euros(value)} for ${nightsPhrase(nights)}`}
          onPointerDown={() => setDragging(true)}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="d5-rail" aria-hidden="true">
          <span className="d5-fill" />
        </span>
        <span className="d5-thumb" aria-hidden="true" />
      </div>
      <div className="d5-scale" aria-hidden="true">
        <span>{euros(min)}</span>
        <span>{euros(max)}</span>
      </div>
    </div>
  );
}

interface ResultsProps {
  city: string;
  nights: number;
  budget: number;
  deals: ShowcaseStay[];
  hidden: ShowcaseHidden[];
  browse: ShowcaseStay[];
  instantCount: number;
  busy: boolean;
  error: string | undefined;
  resultsHref: string;
  onRetry: () => void;
  onBudget: (v: number) => void;
}

function Results({ city, nights, budget, deals, hidden, browse, instantCount, busy, error, resultsHref, onRetry, onBudget }: ResultsProps) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = () => {
    const el = row.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  };

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [deals]);

  const scroll = (direction: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>(".d5-card");
    const distance = card ? card.offsetWidth + 16 : el.clientWidth * 0.8;
    el.scrollBy({ left: direction * distance, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  if (error) {
    return (
      <div className="d5-panel d5-glass" role="alert">
        <h2>Couldn't load stays</h2>
        <p>{error} Check your connection, then try again.</p>
        <button type="button" className="d5-btn" onClick={onRetry}>
          <RotateCw aria-hidden="true" /> Try again
        </button>
      </div>
    );
  }

  const status = busy
    ? `Finding stays for ${euros(budget)}…`
    : deals.length > 0
      ? `${plural(deals.length, "stay", "stays")} for ${euros(budget)}${instantCount > 0 ? `, including ${plural(instantCount, "instant deal", "instant deals")}` : ""}`
      : "";

  return (
    <>
      <div className="d5-results-head">
        <p className="d5-count" role="status" aria-live="polite">
          {status}
        </p>
        {deals.length > 1 && (
          <div className="d5-arrows">
            <button type="button" className="d5-arrow d5-glass" aria-label="Scroll stays back" disabled={edges.start} onClick={() => scroll(-1)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" className="d5-arrow d5-glass" aria-label="Scroll stays forward" disabled={edges.end} onClick={() => scroll(1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {deals.length > 0 ? (
        <div className="d5-row" ref={row} onScroll={measure} aria-busy={busy}>
          {deals.map((stay) => (
            <StayCard key={`${stay.id}-${stay.href}`} stay={stay} nights={nights} />
          ))}
        </div>
      ) : busy ? (
        <div className="d5-row" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="d5-skel d5-glass">
              <i />
              <b />
              <b />
              <b />
            </div>
          ))}
        </div>
      ) : (
        <Empty city={city} nights={nights} budget={budget} browse={browse} onBudget={onBudget} />
      )}

      {hidden.length > 0 && <HiddenNote hidden={hidden} href={resultsHref} dim={busy} />}
    </>
  );
}

function describe(stay: ShowcaseStay) {
  const place = stay.area || stay.city;
  return stay.stars > 0 ? `${stay.stars}-star ${stay.typeLabel.toLowerCase()} in ${place}` : `${stay.typeLabel} in ${place}`;
}

function ratingText(stay: ShowcaseStay) {
  if (stay.rating <= 0) return "New, no reviews yet";
  const score = stay.rating.toFixed(1);
  return stay.reviewCount > 0 ? `Rated ${score} from ${plural(stay.reviewCount, "review", "reviews")}` : `Rated ${score}`;
}

function StayCard({ stay, nights }: { stay: ShowcaseStay; nights: number }) {
  const chip = stay.instant ? "Instant deal" : stay.dealLabel;
  const cover = stay.photos[0];
  return (
    <Link to={stay.href} className="d5-card d5-glass">
      <div className="d5-card-photo">
        {cover ? <img src={photo(cover, 640)} alt={`${stay.name}, ${stay.area || stay.city}`} loading="lazy" /> : null}
        {chip && <span className="d5-chip">{chip}</span>}
      </div>
      <div className="d5-card-body">
        <h3 className="d5-card-name">{stay.name}</h3>
        <p className="d5-card-line">{describe(stay)}</p>
        <p className="d5-card-line">
          {stay.roomTypeName}, sleeps {stay.sleeps}
        </p>
        <p className="d5-card-line">{ratingText(stay)}</p>
        <div className="d5-price-block">
          <div className="d5-price">
            {stay.instant && stay.listTotal > stay.payTotal && (
              <s>
                <span className="d5-sr">Listed at </span>
                {euros(stay.listTotal)}
              </s>
            )}
            <b>{euros(stay.payTotal)}</b>
          </div>
          <p className="d5-price-note">
            {stay.instant
              ? `Your budget, already accepted by the owner${stay.savings > 0 ? `. You save ${euros(stay.savings)}` : ""}.`
              : `List price for ${nightsPhrase(nights)}.`}
          </p>
        </div>
      </div>
    </Link>
  );
}

function HiddenNote({ hidden, href, dim }: { hidden: ShowcaseHidden[]; href: string; dim: boolean }) {
  const offer = hidden[0].offerTotal;
  const save = Math.min(...hidden.map((h) => h.savePercentAtLeast));
  return (
    <Link to={href} className={dim ? "d5-hidden d5-glass is-dim" : "d5-hidden d5-glass"}>
      <span className="d5-hidden-title">
        {hidden.length} more {hidden.length === 1 ? "stay" : "stays"} may accept {euros(offer)}
      </span>
      <span className="d5-hidden-action">
        Send your offer <Send aria-hidden="true" />
      </span>
      <span className="d5-hidden-text">
        {save > 0 ? `If an owner says yes, you save at least ${save}%. ` : ""}Names and photos stay hidden until then.
      </span>
    </Link>
  );
}

function Empty({ city, nights, budget, browse, onBudget }: { city: string; nights: number; budget: number; browse: ShowcaseStay[]; onBudget: (v: number) => void }) {
  const nearest = browse.reduce<number | null>(
    (best, s) => (best === null || Math.abs(s.listTotal - budget) < Math.abs(best - budget) ? s.listTotal : best),
    null,
  );
  return (
    <div className="d5-panel d5-glass">
      <h2>
        No stays in {city} at {euros(budget)}
      </h2>
      {nearest !== null ? (
        <>
          <p>
            The closest list price here is {euros(Math.round(nearest))} for {nightsPhrase(nights)}. Slide {nearest > budget ? "up" : "down"}, or
            try another place below.
          </p>
          <button type="button" className="d5-btn" onClick={() => onBudget(Math.round(nearest))}>
            Show stays at {euros(Math.round(nearest))}
          </button>
        </>
      ) : (
        <p>Nothing in {city} is free for these dates. Try other dates, or another place below.</p>
      )}
    </div>
  );
}

function Trip({
  search,
  nights,
  onNights,
  onChange,
}: {
  search: ShowcaseSearch;
  nights: number;
  onNights: (n: number) => void;
  onChange: (patch: Partial<ShowcaseSearch>) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      chip.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div className="d5-trip" ref={box}>
      <button
        ref={chip}
        type="button"
        className="d5-trip-chip d5-glass"
        aria-expanded={open}
        aria-controls="d5-trip-panel"
        onClick={() => setOpen((o) => !o)}
      >
        <CalendarDays aria-hidden="true" />
        <span>
          {dateRange(search.checkIn, search.checkOut)}, {plural(search.guests, "guest", "guests")}
        </span>
        <span className="d5-sr">: change dates or guests</span>
      </button>
      {open && (
        <div id="d5-trip-panel" className="d5-trip-panel d5-glass" role="group" aria-label="Dates and guests">
          <label className="d5-field">
            <span>Check-in</span>
            <input
              type="date"
              value={search.checkIn}
              min={today()}
              onChange={(e) => {
                const v = e.target.value;
                if (v && v >= today()) onChange({ checkIn: v, checkOut: addDays(v, nights) });
              }}
            />
          </label>
          <Stepper label="Nights" value={nights} min={1} max={14} onChange={onNights} less="Fewer nights" more="More nights" />
          <Stepper label="Guests" value={search.guests} min={1} max={8} onChange={(g) => onChange({ guests: g })} less="Fewer guests" more="More guests" />
          <button type="button" className="d5-btn" onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  less,
  more,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  less: string;
  more: string;
}) {
  return (
    <div className="d5-stepper" role="group" aria-label={label}>
      <span className="d5-stepper-label">{label}</span>
      <button type="button" aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus aria-hidden="true" />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus aria-hidden="true" />
      </button>
    </div>
  );
}

function Dock({ destinations, current, onPick }: { destinations: Destination[]; current: string; onPick: (city: string) => void }) {
  return (
    <nav className="d5-dock d5-glass" aria-label="Places">
      <ul>
        {destinations.map((d) => {
          const thumb = d.gallery[0] ?? d.image ?? undefined;
          return (
            <li key={d.city}>
              <button type="button" aria-pressed={d.city === current} onClick={() => onPick(d.city)}>
                {thumb ? <img src={photo(thumb, 96)} alt="" /> : <i aria-hidden="true" />}
                <span>{d.city}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
