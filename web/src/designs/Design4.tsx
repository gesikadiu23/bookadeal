// Design 4, "Poster": a neo-brutalist travel poster. The search is the headline, a fill-in-the-blank sentence
// whose white boxes are the controls ("€300. 3 nights. Sarandë."), each line fitted to one shared width.
import "@fontsource/anton";
import "@fontsource-variable/archivo";
import "@fontsource-variable/archivo/wdth.css";
import "./design4.css";
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Link } from "react-router";
import { Asterisk, ChevronDown, Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import { addDays, today, weekdayDate } from "../lib/format";
import type { Destination } from "../lib/types";
import {
  budgetChoices,
  euros,
  photo,
  useShowcase,
  type ShowcaseHidden,
  type ShowcaseSearch,
  type ShowcaseStay,
} from "./showcase";

type Update = (patch: Partial<ShowcaseSearch>) => void;

const vars = (v: Record<string, string>) => v as CSSProperties;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const place = (area: string, city: string) => (area && area !== city ? `${area}, ${city}` : city);
/** Stickers are slapped on by hand: each one at its own angle. */
const TILTS = [-6, 4, -3, 7, -8, 3];
/** Per-night amounts offered in the budget box, times the nights. */
const PER_NIGHT = [30, 40, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200, 250, 300, 400];

function perNight(total: number, nights: number) {
  const each = total / Math.max(1, nights);
  return Number.isInteger(each) ? `${euros(each)} a night` : `about ${euros(Math.round(each))} a night`;
}

function budgetOptions(nights: number, current: number) {
  const n = Math.max(1, nights);
  return [...new Set([...PER_NIGHT.map((p) => p * n), ...budgetChoices(n), current])].sort((a, b) => a - b);
}

export default function Design4() {
  // "Try again" remounts the poster with the same search, which reloads destinations and stays.
  const [attempt, setAttempt] = useState(0);
  const [kept, setKept] = useState<ShowcaseSearch>();
  return (
    <Poster
      key={attempt}
      initial={kept}
      onRetry={(s) => {
        setKept(s);
        setAttempt((a) => a + 1);
      }}
    />
  );
}

function Poster({ initial, onRetry }: { initial?: ShowcaseSearch; onRetry: (s: ShowcaseSearch) => void }) {
  const { search, update, nights, destinations, deals, hidden, browse, loading, error, resultsHref } = useShowcase(initial);
  const n = Math.max(1, nights);
  const city = search.city || "Albania";
  const budget = euros(search.budget);
  const dest = destinations.find((d) => d.city === search.city);
  const fullPrice = useMemo(() => {
    const shown = new Set(deals.map((d) => d.id));
    return browse.filter((s) => !shown.has(s.id));
  }, [deals, browse]);
  const cheapest = browse.length ? Math.ceil(Math.min(...browse.map((s) => s.listTotal))) : undefined;
  const busy = loading && !error;

  const dealsTitle = error
    ? "Stays didn't load"
    : loading
      ? `Finding stays at ${budget}`
      : deals.length
        ? `${count(deals.length, "stay")} at ${budget}`
        : `No stays at ${budget}`;

  const status = error
    ? ""
    : loading
      ? `Finding stays at ${budget}`
      : `${count(deals.length, "stay")} at ${budget}, and ${count(hidden.length, "mystery stay")}.`;

  return (
    <div className="d4">
      <header className="d4-hero">
        <div className="d4-bar">
          <Link to="/" className="d4-brand">
            bookadeal
          </Link>
          <p className="d4-tagline">Stays in Albania at the price you name</p>
        </div>

        <div className="d4-hero-grid">
          <div className="d4-hero-main">
            <Headline search={search} nights={n} destinations={destinations} update={update} />
            <p className="d4-hint">Tap a white box to change your search.</p>
          </div>

          <div className="d4-side">
            {dest?.image && (
              <figure className="d4-hero-photo">
                <img src={photo(dest.image, 1000)} alt="" />
                {!error && (
                  <Burst
                    key={busy ? "busy" : `${deals.length}-${hidden.length}-${search.budget}`}
                    busy={busy}
                    deals={deals.length}
                    hidden={hidden.length}
                    budget={budget}
                  />
                )}
              </figure>
            )}
            <Controls search={search} nights={n} update={update} resultsHref={resultsHref} />
          </div>
        </div>
      </header>

      {!error && (
        <Ticker
          stays={deals.length ? deals : browse}
          label={deals.length ? `Stays at ${budget}` : `Full-price stays in ${city}`}
        />
      )}

      <main>
        <section className="d4-sec d4-deals" aria-labelledby="d4-deals-title" aria-busy={busy}>
          <div className="d4-sec-inner">
            <div className="d4-sec-head">
              <h2 id="d4-deals-title" className="d4-sec-title">
                {dealsTitle}
              </h2>
              {!error && (
                <p className="d4-sec-lede">
                  Each one is listed within 5% of {budget}, or is an instant deal: its owner already accepted {budget}.
                  Prices are totals for {count(n, "night")} and {count(search.guests, "guest")}.
                </p>
              )}
            </div>

            {error ? (
              <div className="d4-note" role="alert">
                <p className="d4-note-text">{error}</p>
                <div className="d4-choice-row">
                  <button type="button" className="d4-btn d4-btn-sea" onClick={() => onRetry(search)}>
                    <RotateCcw aria-hidden="true" /> Try again
                  </button>
                </div>
              </div>
            ) : loading && !deals.length ? (
              <Skeleton />
            ) : deals.length ? (
              <ul className={`d4-grid${loading ? " is-stale" : ""}`}>
                {deals.map((stay, i) => (
                  <li key={stay.id} className={i === 0 && deals.length > 1 ? "is-featured" : undefined}>
                    <PosterCard stay={stay} index={i} featured={i === 0 && deals.length > 1} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyNote
                search={search}
                nights={n}
                city={city}
                cheapest={cheapest}
                hiddenCount={hidden.length}
                destinations={destinations}
                update={update}
              />
            )}
          </div>
        </section>

        {!error && hidden.length > 0 && (
          <section className="d4-sec d4-hidden" aria-labelledby="d4-hidden-title">
            <div className="d4-sec-inner">
              <div className="d4-sec-head">
                <h2 id="d4-hidden-title" className="d4-sec-title">
                  {count(hidden.length, "mystery stay")}
                </h2>
                <p className="d4-sec-lede">
                  Their owners may accept {budget} for your dates. Names and photos stay hidden until an owner says yes.
                </p>
              </div>
              <ul className={`d4-grid${loading ? " is-stale" : ""}`}>
                {hidden.map((deal, i) => (
                  <li key={`${deal.area}-${deal.roomTypeName}-${i}`}>
                    <MysteryCard deal={deal} index={i} href={resultsHref} />
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {!error && fullPrice.length > 0 && (
          <FullPrice stays={fullPrice} city={city} nights={n} other={deals.length > 0} stale={loading} />
        )}
      </main>

      <footer className="d4-foot">
        <p className="d4-foot-brand">bookadeal</p>
        <p className="d4-foot-text">
          Prices are totals in euros for the whole stay: {count(n, "night")}, {count(search.guests, "guest")}.
        </p>
        <Link to="/" className="d4-foot-link">
          Go to bookadeal
        </Link>
      </footer>

      <p className="d4-sr" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

/* ---------- The headline: the search as a sentence ---------- */

function Headline({
  search,
  nights,
  destinations,
  update,
}: {
  search: ShowcaseSearch;
  nights: number;
  destinations: Destination[];
  update: Update;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const city = search.city || "Albania";
  useFitLines(ref, `${search.budget}|${nights}|${city}`);
  const nightOptions = Array.from({ length: Math.max(14, nights) }, (_, i) => i + 1);

  return (
    <h1 className="d4-headline" ref={ref}>
      <span className="d4-sr">Your search: </span>
      <span className="d4-line" data-fit="">
        <Slab
          label="Budget for the whole stay"
          text={euros(search.budget)}
          value={String(search.budget)}
          onChange={(v) => update({ budget: Number(v) })}
        >
          {budgetOptions(nights, search.budget).map((b) => (
            <option key={b} value={b}>{`${euros(b)}, ${perNight(b, nights)}`}</option>
          ))}
        </Slab>
        <span className="d4-word" aria-hidden="true">
          .
        </span>
      </span>
      <span className="d4-line" data-fit="">
        <Slab
          label="Number of nights"
          text={String(nights)}
          value={String(nights)}
          onChange={(v) => update({ checkOut: addDays(search.checkIn, Number(v)) })}
        >
          {nightOptions.map((k) => (
            <option key={k} value={k}>
              {count(k, "night")}
            </option>
          ))}
        </Slab>
        <span className="d4-word is-spaced" aria-hidden="true">
          {nights === 1 ? "night." : "nights."}
        </span>
      </span>
      <span className="d4-line" data-fit="">
        <Slab
          label="Destination"
          text={city}
          value={search.city}
          disabled={!destinations.length}
          onChange={(v) => update({ city: v })}
        >
          {destinations.length ? (
            destinations.map((d) => (
              <option key={d.city} value={d.city}>{`${d.city}, ${count(d.propertyCount, "stay")}`}</option>
            ))
          ) : (
            <option value="">Albania</option>
          )}
        </Slab>
        <span className="d4-word" aria-hidden="true">
          .
        </span>
      </span>
    </h1>
  );
}

/** A white box in the headline: the word you see, with a native select laid over it. */
function Slab({
  label,
  text,
  value,
  disabled,
  onChange,
  children,
}: {
  label: string;
  text: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <span className="d4-slab" data-disabled={disabled || undefined}>
      <span className="d4-slab-text" aria-hidden="true">
        {text}
      </span>
      <span className="d4-slab-caret" aria-hidden="true">
        <ChevronDown />
      </span>
      <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </span>
  );
}

/**
 * Sizes each `[data-fit]` line so all lines fill the headline's width, like a set poster, then shrinks the
 * stack together if it would be taller than the screen allows. Runs again on resize and once fonts load.
 */
function useFitLines(ref: RefObject<HTMLElement | null>, signature: string) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    let frame = 0;
    let lastWidth = -1;

    const fit = () => {
      const avail = box.clientWidth;
      if (!avail) return;
      lastWidth = avail;
      const lines = [...box.querySelectorAll<HTMLElement>("[data-fit]")];
      const size = (el: HTMLElement) => parseFloat(getComputedStyle(el).fontSize);
      for (const line of lines) {
        for (let i = 0; i < 3; i++) {
          const current = size(line);
          const width = line.getBoundingClientRect().width;
          if (!current || !width) break;
          const next = (current * avail * 0.985) / width;
          if (Math.abs(next - current) < 0.25) break;
          line.style.fontSize = `${next}px`;
        }
      }
      const budget = Math.max(220, window.innerHeight - (window.innerWidth >= 960 ? 190 : 230));
      const height = box.getBoundingClientRect().height;
      if (height > budget) {
        const scale = budget / height;
        for (const line of lines) line.style.fontSize = `${size(line) * scale}px`;
      }
    };

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    fit();
    const ro = new ResizeObserver(() => {
      if (box.clientWidth !== lastWidth) schedule();
    });
    ro.observe(box);
    window.addEventListener("resize", schedule);
    const fonts = document.fonts;
    fonts.addEventListener("loadingdone", schedule);
    void fonts.ready.then(schedule);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      fonts.removeEventListener("loadingdone", schedule);
    };
  }, [ref, signature]);
}

/* ---------- Hero side: photo sticker and the rest of the search ---------- */

function Burst({ busy, deals, hidden, budget }: { busy: boolean; deals: number; hidden: number; budget: string }) {
  return (
    <div className="d4-burst" aria-hidden="true">
      <span className="d4-burst-shape" />
      <span className="d4-burst-text">
        {busy ? (
          <b className="is-word">Searching</b>
        ) : (
          <>
            <b>{deals}</b>
            <span>
              {deals === 1 ? "stay" : "stays"} at {budget}
            </span>
            {hidden > 0 && <span>+{hidden} mystery</span>}
          </>
        )}
      </span>
    </div>
  );
}

function Controls({
  search,
  nights,
  update,
  resultsHref,
}: {
  search: ShowcaseSearch;
  nights: number;
  update: Update;
  resultsHref: string;
}) {
  return (
    <div className="d4-controls">
      <div className="d4-fields">
        <label className="d4-field">
          <span className="d4-label">Check in</span>
          <input
            className="d4-date"
            type="date"
            min={today()}
            defaultValue={search.checkIn}
            onChange={(e) => {
              const v = e.target.value;
              if (v && v >= today()) update({ checkIn: v, checkOut: addDays(v, nights) });
            }}
          />
        </label>
        <div className="d4-field">
          <span className="d4-label" id="d4-guests-label">
            Guests
          </span>
          <div className="d4-stepper" role="group" aria-labelledby="d4-guests-label">
            <button
              type="button"
              aria-label="Remove a guest"
              disabled={search.guests <= 1}
              onClick={() => update({ guests: search.guests - 1 })}
            >
              <Minus aria-hidden="true" />
            </button>
            <output aria-live="polite">{search.guests}</output>
            <button
              type="button"
              aria-label="Add a guest"
              disabled={search.guests >= 12}
              onClick={() => update({ guests: search.guests + 1 })}
            >
              <Plus aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <p className="d4-stay-line">
        {weekdayDate(search.checkIn)} to {weekdayDate(search.checkOut)}, {perNight(search.budget, nights)}
      </p>
      <Link to={resultsHref} className="d4-btn d4-btn-sea d4-cta">
        See all results
      </Link>
    </div>
  );
}

/* ---------- Ticker ---------- */

function Ticker({ stays, label }: { stays: ShowcaseStay[]; label: string }) {
  const [paused, setPaused] = useState(false);
  const items = stays.slice(0, 12);
  if (!items.length) return null;
  // Enough copies that the band never shows a gap; the track slides by exactly one copy and loops.
  const copies = Math.max(2, Math.ceil(8 / items.length) + 1);

  const row = (copy: number) => (
    <ul className="d4-ticker-row" key={copy} aria-hidden={copy > 0 || undefined}>
      {items.map((s) => (
        <li key={s.id}>
          <Link to={s.href} className="d4-tk-link" tabIndex={copy > 0 ? -1 : undefined}>
            <span>{s.name}</span>
            {s.instant ? (
              <>
                <span className="d4-sr">list price</span>
                <s>{euros(s.listTotal)}</s>
                <span aria-hidden="true">→</span>
                <span className="d4-sr">, your price</span>
                <b>{euros(s.payTotal)}</b>
              </>
            ) : (
              <b>{euros(s.payTotal)}</b>
            )}
          </Link>
          <Asterisk className="d4-tk-sep" aria-hidden="true" />
        </li>
      ))}
    </ul>
  );

  return (
    <section className={`d4-ticker${paused ? " is-paused" : ""}`} aria-label={label}>
      <button
        type="button"
        className="d4-ticker-toggle"
        aria-label={paused ? "Play the ticker" : "Pause the ticker"}
        onClick={() => setPaused((p) => !p)}
      >
        {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
      </button>
      <div className="d4-ticker-window">
        <div
          className="d4-ticker-track"
          style={vars({ "--d4-shift": `${-100 / copies}%`, "--d4-dur": `${Math.max(18, items.length * 4.5)}s` })}
        >
          {Array.from({ length: copies }, (_, i) => row(i))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Cards ---------- */

function Facts({ stars, rating, reviews }: { stars: number; rating: number; reviews?: number }) {
  const score = rating.toFixed(1);
  return (
    <span className="d4-facts">
      {stars > 0 && (
        <span className="d4-stars" role="img" aria-label={`${stars} stars`}>
          {"★".repeat(stars)}
        </span>
      )}
      <span>
        {rating > 0
          ? reviews
            ? `${score}/10 from ${count(reviews, "review")}`
            : `Rated ${score}/10`
          : "No reviews yet"}
      </span>
    </span>
  );
}

function PosterCard({ stay, index, featured }: { stay: ShowcaseStay; index: number; featured: boolean }) {
  const img = stay.photos[0];
  return (
    <Link to={stay.href} className={`d4-card${featured ? " is-featured" : ""}`}>
      <div className="d4-card-photo">
        {img ? (
          <img src={photo(img, featured ? 1100 : 700)} alt={stay.name} loading="lazy" />
        ) : (
          <span className="d4-hatch" />
        )}
        <span
          className={`d4-sticker${stay.instant ? " is-sea" : ""}`}
          style={vars({ "--d4-tilt": `${TILTS[index % TILTS.length]}deg` })}
        >
          {stay.instant ? (
            <>
              <s>
                <span className="d4-sr">List price </span>
                {euros(stay.listTotal)}
              </s>
              <b>
                <span className="d4-sr">, your price </span>
                {euros(stay.payTotal)}
              </b>
            </>
          ) : (
            <>
              <b>{euros(stay.payTotal)}</b>
              <small>List price</small>
            </>
          )}
        </span>
      </div>
      <div className="d4-card-body">
        <h3 className="d4-card-name">{stay.name}</h3>
        <p className="d4-card-where">
          {stay.typeLabel} in {place(stay.area, stay.city)}
        </p>
        <Facts stars={stay.stars} rating={stay.rating} reviews={stay.reviewCount} />
        <p className="d4-card-room">
          {stay.roomTypeName}, sleeps {stay.sleeps}
        </p>
        {featured && stay.summary && <p className="d4-card-summary">{stay.summary}</p>}
        {(stay.instant || stay.dealLabel) && (
          <div className="d4-chips">
            {stay.instant && (
              <span className="d4-chip is-sea">
                Instant deal{stay.savings > 0 ? `, ${euros(stay.savings)} off` : ""}
              </span>
            )}
            {stay.dealLabel && <span className="d4-chip">{stay.dealLabel}</span>}
          </div>
        )}
      </div>
    </Link>
  );
}

function MysteryCard({ deal, index, href }: { deal: ShowcaseHidden; index: number; href: string }) {
  return (
    <Link to={href} className="d4-mystery">
      <div className="d4-mystery-top">
        <div className="d4-mystery-mark" aria-hidden="true">
          <span>?</span>
        </div>
        <span className="d4-sticker is-sea" style={vars({ "--d4-tilt": `${TILTS[(index + 1) % TILTS.length]}deg` })}>
          <small>May accept</small>
          <b>{euros(deal.offerTotal)}</b>
        </span>
      </div>
      <div className="d4-card-body">
        <h3 className="d4-card-name">
          {deal.typeLabel} in {deal.area || deal.city}
        </h3>
        {deal.area && deal.area !== deal.city && <p className="d4-card-where">{deal.city}</p>}
        <Facts stars={deal.stars} rating={deal.rating} />
        <p className="d4-card-room">{deal.roomTypeName}</p>
        {deal.savePercentAtLeast > 0 && (
          <p className="d4-save">At least {deal.savePercentAtLeast}% below the list price</p>
        )}
        <span className="d4-mystery-cta">Offer {euros(deal.offerTotal)} in the results</span>
      </div>
    </Link>
  );
}

function Skeleton() {
  return (
    <ul className="d4-grid" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <li key={i}>
          <div className="d4-skel">
            <span className="d4-skel-photo">
              <span className="d4-hatch" />
            </span>
            <span className="d4-skel-line" />
            <span className="d4-skel-line is-short" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Empty and full price ---------- */

function EmptyNote({
  search,
  nights,
  city,
  cheapest,
  hiddenCount,
  destinations,
  update,
}: {
  search: ShowcaseSearch;
  nights: number;
  city: string;
  cheapest: number | undefined;
  hiddenCount: number;
  destinations: Destination[];
  update: Update;
}) {
  const budgets = budgetChoices(nights).filter((b) => b !== search.budget);
  const others = destinations.filter((d) => d.city !== search.city).slice(0, 6);
  return (
    <div className="d4-note">
      <p className="d4-note-text">
        Nothing in {city} is listed within 5% of {euros(search.budget)} for these dates, and no owner has pre-approved
        it.
        {hiddenCount > 0 && ` ${count(hiddenCount, "owner")} below may still accept it.`}
      </p>
      <div className="d4-note-group">
        <p className="d4-note-label">Try another budget</p>
        <div className="d4-choice-row">
          {cheapest !== undefined && cheapest !== search.budget && !budgets.includes(cheapest) && (
            <button type="button" className="d4-btn d4-btn-sea has-sub" onClick={() => update({ budget: cheapest })}>
              {euros(cheapest)}
              <small>Lowest list price here</small>
            </button>
          )}
          {budgets.map((b) => (
            <button key={b} type="button" className="d4-btn has-sub" onClick={() => update({ budget: b })}>
              {euros(b)}
              <small>{perNight(b, nights)}</small>
            </button>
          ))}
        </div>
      </div>
      {others.length > 0 && (
        <div className="d4-note-group">
          <p className="d4-note-label">Or try another place</p>
          <div className="d4-choice-row">
            {others.map((d) => (
              <button key={d.city} type="button" className="d4-btn has-sub" onClick={() => update({ city: d.city })}>
                {d.city}
                <small>From {euros(d.fromPrice)} a night</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FullPrice({
  stays,
  city,
  nights,
  other,
  stale,
}: {
  stays: ShowcaseStay[];
  city: string;
  nights: number;
  other: boolean;
  stale: boolean;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? stays : stays.slice(0, 8);
  return (
    <section className="d4-sec d4-full" aria-labelledby="d4-full-title">
      <div className="d4-sec-inner">
        <div className="d4-sec-head">
          <h2 id="d4-full-title" className="d4-sec-title">
            Full price
          </h2>
          <p className="d4-sec-lede">
            {count(stays.length, other ? "other stay" : "stay")} in {city} for these dates, at the list price.
          </p>
        </div>
        <ul className={`d4-rows${stale ? " is-stale" : ""}`}>
          {shown.map((s) => (
            <li key={s.id}>
              <Link to={s.href} className="d4-row">
                {s.photos[0] ? (
                  <img className="d4-row-thumb" src={photo(s.photos[0], 240)} alt="" loading="lazy" />
                ) : (
                  <span className="d4-row-thumb">
                    <span className="d4-hatch" />
                  </span>
                )}
                <span className="d4-row-text">
                  <span className="d4-row-name">{s.name}</span>
                  <span className="d4-row-meta">
                    {s.typeLabel} in {place(s.area, s.city)}
                  </span>
                  <Facts stars={s.stars} rating={s.rating} reviews={s.reviewCount} />
                </span>
                <span className="d4-row-price">
                  {euros(s.listTotal)}
                  <small>for {count(nights, "night")}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {stays.length > 8 && (
          <button type="button" className="d4-btn d4-more" aria-expanded={all} onClick={() => setAll((a) => !a)}>
            {all ? "Show fewer" : `Show all ${stays.length}`}
          </button>
        )}
      </div>
    </section>
  );
}
