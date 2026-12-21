// Design 2, "Stories": sunny and playful. Cities sit in a ring of story avatars; tapping one plays its stays full
// screen like stories. Below, what the budget gets arrives as a chat thread, one message per stay.
import "@fontsource-variable/baloo-2";
import "./design2.css";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type AnimationEvent as ReactAnimationEvent,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight, Minus, Pause, Play, Plus, RotateCw, X } from "lucide-react";
import { dateRange, plural } from "../lib/format";
import type { Destination } from "../lib/types";
import { budgetChoices, euros, photo, useShowcase, type ShowcaseHidden, type ShowcaseSearch, type ShowcaseStay } from "./showcase";

type Story = { kind: "stay"; stay: ShowcaseStay } | { kind: "hidden"; deal: ShowcaseHidden };

/** How long each story plays before moving on. Hidden deals are text only, so they get a little longer. */
const STAY_MS = 4000;
const SECRET_MS = 5000;
const MAX_STAY_STORIES = 10;
const MAX_SECRET_STORIES = 3;
const THREAD_STAYS = 8;
const THREAD_SECRETS = 3;
const MAX_GUESTS = 8;

const REACTIONS = [
  { emoji: "😍", label: "Love it" },
  { emoji: "🔥", label: "Hot" },
  { emoji: "🤑", label: "Great price" },
  { emoji: "👀", label: "Curious" },
  { emoji: "🙈", label: "Not for me" },
] as const;

const yourNights = (n: number) => (n === 1 ? "your night" : `your ${n} nights`);

const cityPhoto = (d: Destination | undefined, width: number) => photo(d?.gallery[0] ?? d?.image ?? undefined, width);

/** "A 4-star hotel in Lungomare", "An apartment in Blloku". Never a name: hidden deals stay anonymous. */
function hiddenTitle(h: ShowcaseHidden): string {
  const type = h.typeLabel.toLowerCase();
  const what = h.stars > 0 ? `${h.stars}-star ${type}` : type;
  return `${/^[aeiou]/i.test(what) ? "An" : "A"} ${what} in ${h.area}`;
}

/** "4-star hotel, rated 8.9 from 120 reviews" or "Guesthouse, no reviews yet". */
function stayFacts(s: ShowcaseStay): string {
  const kind = `${s.stars > 0 ? `${s.stars}-star ` : ""}${s.typeLabel.toLowerCase()}`;
  const rating = s.rating > 0 ? `rated ${s.rating.toFixed(1)} from ${plural(s.reviewCount, "review")}` : "no reviews yet";
  return `${kind.charAt(0).toUpperCase()}${kind.slice(1)}, ${rating}`;
}

/** Budgets to suggest next to the current one: the nearest quick choices either side, and the lowest real price. */
function otherBudgets(budget: number, nights: number, cheapest?: number): number[] {
  const choices = budgetChoices(nights);
  const out = [choices.filter((b) => b < budget).at(-1), choices.find((b) => b > budget)];
  if (cheapest !== undefined) out.push(Math.ceil(cheapest / 10) * 10);
  return [...new Set(out.filter((b): b is number => b !== undefined && b !== budget))].sort((a, b) => a - b);
}

function useReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const onChange = () => setReduced(m.matches);
    m.addEventListener("change", onChange);
    return () => m.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

export default function Design2() {
  const sc = useShowcase();
  const { search, nights, destinations, deals, hidden, browse, loading, error, resultsHref, update } = sc;
  const reduced = useReducedMotion();

  // `pending` covers the gap between asking for a change and the search starting, so stale stays never show.
  const [pending, setPending] = useState(false);
  const sawLoading = useRef(false);
  const change = useCallback(
    (patch: Partial<ShowcaseSearch>) => {
      const keys = Object.keys(patch) as (keyof ShowcaseSearch)[];
      if (!keys.some((k) => patch[k] !== search[k])) return;
      sawLoading.current = false;
      setPending(true);
      update(patch);
    },
    [search, update],
  );
  useEffect(() => {
    if (!pending) return;
    if (loading) sawLoading.current = true;
    else if (sawLoading.current) setPending(false);
  }, [loading, pending]);

  // The stepper moves a draft at once and searches when the guest stops tapping.
  const [draft, setDraft] = useState(search.budget);
  useEffect(() => setDraft(search.budget), [search.budget]);
  useEffect(() => {
    if (draft === search.budget) return;
    const t = window.setTimeout(() => change({ budget: draft }), 450);
    return () => window.clearTimeout(t);
  }, [draft, search.budget, change]);
  const pickBudget = (b: number) => {
    setDraft(b);
    change({ budget: b });
  };

  const ready = !loading && !pending;
  const busy = !ready || draft !== search.budget;
  const n = Math.max(1, nights);
  const step = 10 * n;
  const minBudget = 30 * n;
  const maxBudget = 1000 * n;
  const city = search.city || "Albania";
  const dest = destinations.find((d) => d.city === search.city);
  const cityIndex = destinations.findIndex((d) => d.city === search.city);
  const dates = dateRange(search.checkIn, search.checkOut);
  const guests = plural(search.guests, "guest");
  const cheapest = browse.length ? Math.min(...browse.map((b) => b.payTotal)) : undefined;
  const suggestions = otherBudgets(search.budget, nights, deals.length || hidden.length ? undefined : cheapest);

  // ---- Story viewer ----
  const [viewer, setViewer] = useState<{ index: number; run: number } | null>(null);
  // On wide screens the ring shows two rows of cities until someone asks for all of them.
  const [allCities, setAllCities] = useState(false);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const opener = useRef<HTMLElement | null>(null);

  const stories = useMemo<Story[]>(
    () =>
      error
        ? []
        : [
            ...deals.slice(0, MAX_STAY_STORIES).map((stay) => ({ kind: "stay" as const, stay })),
            ...hidden.slice(0, MAX_SECRET_STORIES).map((deal) => ({ kind: "hidden" as const, deal })),
          ],
    [deals, hidden, error],
  );

  const showCity = (next: string, run: number) => {
    change({ city: next });
    setSeen((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
    setViewer({ index: 0, run });
  };
  const openCity = (next: string) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    showCity(next, 0);
  };
  const closeViewer = useCallback(() => {
    setViewer(null);
    const back = opener.current;
    requestAnimationFrame(() => back?.focus());
  }, []);
  const nextStory = () => {
    if (!viewer || !ready) return;
    if (viewer.index < stories.length - 1) {
      setViewer({ index: viewer.index + 1, run: viewer.run + 1 });
      return;
    }
    const after = destinations[cityIndex + 1];
    if (after) showCity(after.city, viewer.run + 1);
    else closeViewer();
  };
  const prevStory = () => {
    if (!viewer) return;
    if (viewer.index > 0) {
      setViewer({ index: viewer.index - 1, run: viewer.run + 1 });
      return;
    }
    const before = ready && cityIndex > 0 ? destinations[cityIndex - 1] : undefined;
    if (before) showCity(before.city, viewer.run + 1);
    else setViewer({ index: 0, run: viewer.run + 1 });
  };

  // ---- Chat thread and reactions ----
  const replies = useMemo(() => {
    const out: { key: string; story: Story }[] = [];
    const secrets = hidden.slice(0, THREAD_SECRETS);
    let h = 0;
    deals.slice(0, THREAD_STAYS).forEach((stay, i) => {
      out.push({ key: `s${stay.id}`, story: { kind: "stay", stay } });
      if (i % 3 === 2 && h < secrets.length) out.push({ key: `h${h}`, story: { kind: "hidden", deal: secrets[h++] } });
    });
    for (; h < secrets.length; h++) out.push({ key: `h${h}`, story: { kind: "hidden", deal: secrets[h] } });
    return out;
  }, [deals, hidden]);

  const [reactions, setReactions] = useState<Record<string, string>>({});
  const [tray, setTray] = useState<string | null>(null);
  useEffect(() => {
    if (!tray) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest(`[data-reply="${CSS.escape(tray)}"]`)) setTray(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTray(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [tray]);
  const react = (id: string, emoji: string) => {
    setReactions((r) => {
      const next = { ...r };
      if (next[id] === emoji) delete next[id];
      else next[id] = emoji;
      return next;
    });
    setTray(null);
  };

  const total = deals.length + hidden.length;
  const found = [
    deals.length ? `${plural(deals.length, "stay")} at your price` : "",
    hidden.length ? plural(hidden.length, "hidden deal") : "",
  ]
    .filter(Boolean)
    .join(", plus ");
  const status = error ? error : busy ? `Finding stays in ${city}` : total ? `${found}.` : `No stays in ${city} at ${euros(search.budget)}.`;

  let thread: ReactNode;
  if (error) {
    thread = (
      <div className="d2-note d2-note--error">
        <b>Stays didn't load.</b>
        <p>{error}</p>
        <button type="button" className="d2-pill" onClick={() => window.location.reload()}>
          <RotateCw aria-hidden="true" /> Try again
        </button>
      </div>
    );
  } else if (busy) {
    thread = (
      <div className="d2-msg">
        <span className="d2-msg-avatar d2-msg-avatar--blank" aria-hidden="true" />
        <div className="d2-bubble d2-typing" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  } else if (total === 0) {
    thread = (
      <>
        <div className="d2-note">
          <b>
            No stays in {city} at {euros(search.budget)} for these dates.
          </b>
          {cheapest !== undefined && (
            <p>
              The lowest price there is {euros(cheapest)} for {yourNights(nights)}.
            </p>
          )}
          <p>Try another budget, or pick another city.</p>
        </div>
        <QuickReplies budgets={suggestions} onPick={pickBudget} />
      </>
    );
  } else {
    thread = (
      <>
        <p className="d2-system">
          {found}. <span className="d2-system-hint">Tap a message to react.</span>
        </p>
        <ol className="d2-replies" key={`${search.city}|${search.budget}|${search.guests}`}>
          {replies.map(({ key, story }, i) => {
            const id = story.kind === "hidden" ? `${search.city}|${search.budget}|${key}` : key;
            return (
              <Reply
                key={key}
                id={id}
                story={story}
                i={i}
                nights={nights}
                resultsHref={resultsHref}
                reaction={reactions[id]}
                open={tray === id}
                onTap={() => setTray(tray === id ? null : id)}
                onReact={(emoji) => react(id, emoji)}
              />
            );
          })}
        </ol>
        <QuickReplies budgets={suggestions} onPick={pickBudget} />
        <Link className="d2-all" to={resultsHref}>
          {total === 1 ? "Open it in the results" : `See all ${total} in the results`}
        </Link>
      </>
    );
  }

  return (
    <div className="d2">
      <div className="d2-wrap">
        <header className="d2-top">
          <Link to="/" className="d2-logo">
            bookadeal
          </Link>
        </header>

        <div className="d2-intro">
          <h1 className="d2-title">Name your price. See who says yes.</h1>
          <p className="d2-lede">Set a budget, then tap a city to flick through its stays. Hosts who can do your price reply in the chat.</p>
        </div>

        <section className="d2-cities" aria-labelledby="d2-cities-title">
        <h2 id="d2-cities-title" className="d2-cities-title">
          Pick a city to watch
        </h2>
        {destinations.length > 0 ? (
          <>
          <ul className={`d2-ring${allCities ? " is-all" : ""}`} aria-label="Cities">
            {destinations.map((d) => (
              <li key={d.city}>
                <button
                  type="button"
                  className={`d2-avatar${seen.has(d.city) ? " is-seen" : ""}${d.city === search.city ? " is-current" : ""}`}
                  aria-label={`Watch stays in ${d.city}`}
                  onClick={() => openCity(d.city)}
                >
                  <span className="d2-avatar-ring">
                    <img src={cityPhoto(d, 200)} alt="" loading="lazy" />
                  </span>
                  <span className="d2-avatar-name">{d.city}</span>
                </button>
              </li>
            ))}
          </ul>
          {destinations.length > 12 && !allCities && (
            <button type="button" className="d2-more-cities" onClick={() => setAllCities(true)}>
              All {destinations.length} places
            </button>
          )}
          </>
        ) : (
          !error && (
            <ul className="d2-ring" aria-hidden="true">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i}>
                  <span className="d2-avatar">
                    <span className="d2-avatar-ring d2-skel" />
                    <span className="d2-avatar-name d2-skel d2-skel--text" />
                  </span>
                </li>
              ))}
            </ul>
          )
        )}
        </section>

        <section className="d2-budget" aria-labelledby="d2-budget-label">
          <h2 id="d2-budget-label" className="d2-label">
            Your budget for the whole stay
          </h2>
          <div className="d2-stepper">
            <button
              type="button"
              className="d2-step"
              disabled={draft - step < minBudget}
              aria-label={`Lower the budget to ${euros(Math.max(minBudget, draft - step))}`}
              onClick={() => setDraft(Math.max(minBudget, draft - step))}
            >
              <Minus aria-hidden="true" />
            </button>
            <output className="d2-amount" aria-live="polite">
              {euros(draft)}
            </output>
            <button
              type="button"
              className="d2-step"
              disabled={draft + step > maxBudget}
              aria-label={`Raise the budget to ${euros(Math.min(maxBudget, draft + step))}`}
              onClick={() => setDraft(Math.min(maxBudget, draft + step))}
            >
              <Plus aria-hidden="true" />
            </button>
          </div>
          <div className="d2-trip">
            <p>
              {plural(nights, "night")}, {dates}, about {euros(Math.round(draft / n))} a night
            </p>
            <div className="d2-guests" role="group" aria-label="Guests">
              <button
                type="button"
                className="d2-mini"
                aria-label="Fewer guests"
                disabled={search.guests <= 1}
                onClick={() => change({ guests: search.guests - 1 })}
              >
                <Minus aria-hidden="true" />
              </button>
              <span aria-live="polite">{guests}</span>
              <button
                type="button"
                className="d2-mini"
                aria-label="More guests"
                disabled={search.guests >= MAX_GUESTS}
                onClick={() => change({ guests: search.guests + 1 })}
              >
                <Plus aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="d2-chips" role="group" aria-label="Quick budgets">
            {budgetChoices(nights).map((b) => (
              <button key={b} type="button" className="d2-chip" aria-pressed={b === draft} onClick={() => pickBudget(b)}>
                {euros(b)}
              </button>
            ))}
          </div>
        </section>

        <section className="d2-chat" aria-labelledby="d2-chat-title">
          <div className="d2-chat-head">
            {dest ? (
              <img className="d2-chat-avatar" src={cityPhoto(dest, 120)} alt="" />
            ) : (
              <span className="d2-chat-avatar" aria-hidden="true" />
            )}
            <div className="d2-chat-who">
              <h2 id="d2-chat-title">{city}</h2>
              <p>
                {dates}, {guests}
              </p>
            </div>
            <button
              type="button"
              className="d2-watch"
              disabled={!search.city}
              aria-label={`Watch stays in ${city}`}
              onClick={() => openCity(search.city)}
            >
              <Play aria-hidden="true" /> Watch
            </button>
          </div>

          <div className="d2-thread">
            <div className="d2-msg d2-msg--me">
              <p className="d2-bubble d2-bubble--me">
                Hi! Any stays in {city} for {euros(draft)}? {guests}, {dates}.
              </p>
            </div>
            <p className="d2-vh" role="status">
              {status}
            </p>
            {thread}
          </div>
        </section>

        <p className="d2-foot">
          Live stays and prices from bookadeal for {dates}, {guests}.
        </p>
        <span id="d2-react-hint" className="d2-vh">
          Opens reactions
        </span>
      </div>

      {viewer && (
        <StoryViewer
          city={city}
          dest={dest}
          stories={stories}
          index={viewer.index}
          run={viewer.run}
          ready={ready}
          error={error}
          nights={nights}
          budget={search.budget}
          resultsHref={resultsHref}
          reduced={reduced}
          suggestions={suggestions}
          nextCity={destinations[cityIndex + 1]?.city}
          prevDest={cityIndex > 0 ? destinations[cityIndex - 1] : undefined}
          nextDest={destinations[cityIndex + 1]}
          onNext={nextStory}
          onPrev={prevStory}
          onClose={closeViewer}
          onBudget={pickBudget}
        />
      )}
    </div>
  );
}

function QuickReplies({ budgets, onPick }: { budgets: number[]; onPick: (b: number) => void }) {
  if (budgets.length === 0) return null;
  return (
    <div className="d2-quick" role="group" aria-label="Try another budget">
      {budgets.map((b) => (
        <button key={b} type="button" className="d2-quick-btn" onClick={() => onPick(b)}>
          Try {euros(b)}
        </button>
      ))}
    </div>
  );
}

interface ReplyProps {
  id: string;
  story: Story;
  i: number;
  nights: number;
  resultsHref: string;
  reaction: string | undefined;
  open: boolean;
  onTap: () => void;
  onReact: (emoji: string) => void;
}

/** One message from a stay. Real deals show the stay's photo and name; hidden deals stay anonymous. */
function Reply({ id, story, i, nights, resultsHref, reaction, open, onTap, onReact }: ReplyProps) {
  let avatar: ReactNode;
  let text: ReactNode;
  let sub: string;
  let foot: ReactNode;
  if (story.kind === "stay") {
    const s = story.stay;
    avatar = s.photos[0] ? (
      <img className="d2-msg-avatar" src={photo(s.photos[0], 120)} alt="" loading="lazy" />
    ) : (
      <span className="d2-msg-avatar" aria-hidden="true">
        {s.name.charAt(0)}
      </span>
    );
    text = s.instant ? (
      <>
        <b>{s.name}</b> can do {euros(s.payTotal)} for {yourNights(nights)} (usually {euros(s.listTotal)}).
      </>
    ) : (
      <>
        <b>{s.name}</b> is {euros(s.payTotal)} for {yourNights(nights)}.
      </>
    );
    sub = `${s.roomTypeName} for ${s.sleeps}, ${s.area}`;
    foot = (
      <>
        {s.instant && <span className="d2-sticker d2-sticker--flag">Instant deal</span>}
        <Link className="d2-link" to={s.href}>
          See this stay
        </Link>
      </>
    );
  } else {
    const h = story.deal;
    avatar = (
      <span className="d2-msg-avatar d2-msg-avatar--secret" aria-hidden="true">
        ?
      </span>
    );
    text = (
      <>
        {hiddenTitle(h)} may take {euros(h.offerTotal)} for {yourNights(nights)}.
      </>
    );
    sub = `${h.savePercentAtLeast > 0 ? `At least ${h.savePercentAtLeast}% off. ` : ""}Its name shows once the owner says yes.`;
    foot = (
      <>
        <span className="d2-sticker d2-sticker--sun">Hidden deal</span>
        <Link className="d2-link" to={resultsHref}>
          Find it in the results
        </Link>
      </>
    );
  }
  const picked = REACTIONS.find((r) => r.emoji === reaction);

  return (
    <li className="d2-msg" data-reply={id} style={{ "--i": Math.min(i, 8) } as CSSProperties}>
      {avatar}
      <div className={`d2-bubble${story.kind === "hidden" ? " d2-bubble--secret" : ""}${reaction ? " has-reaction" : ""}`}>
        <button type="button" className="d2-bubble-tap" aria-expanded={open} aria-describedby="d2-react-hint" onClick={onTap}>
          {text}
          <span className="d2-bubble-sub">{sub}</span>
        </button>
        {open && (
          <div className="d2-tray" role="group" aria-label="Reactions">
            {REACTIONS.map((r) => (
              <button key={r.emoji} type="button" aria-label={r.label} aria-pressed={reaction === r.emoji} onClick={() => onReact(r.emoji)}>
                {r.emoji}
              </button>
            ))}
          </div>
        )}
        <div className="d2-bubble-foot">{foot}</div>
        {picked && (
          <span className="d2-reaction" role="img" aria-label={`You reacted: ${picked.label}`}>
            {picked.emoji}
          </span>
        )}
      </div>
    </li>
  );
}

interface ViewerProps {
  city: string;
  dest: Destination | undefined;
  stories: Story[];
  index: number;
  run: number;
  ready: boolean;
  error: string | undefined;
  nights: number;
  budget: number;
  resultsHref: string;
  reduced: boolean;
  suggestions: number[];
  nextCity: string | undefined;
  /** The cities either side, for the laptop's side cards. */
  prevDest: Destination | undefined;
  nextDest: Destination | undefined;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
  onBudget: (b: number) => void;
}

/** Keeps Tab inside the open viewer. */
function trapFocus(e: KeyboardEvent, root: HTMLElement | null) {
  if (!root) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")).filter((el) => el.offsetParent !== null);
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (!root.contains(active)) {
    e.preventDefault();
    first.focus();
  } else if (e.shiftKey && active === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * The full-screen story viewer: segmented progress, auto-advance, tap halves for next and previous, press and
 * hold to pause, swipe down or Escape to close, arrow keys for keyboard users.
 */
function StoryViewer(props: ViewerProps) {
  const { city, dest, stories, index, run, ready, error, nights, budget, resultsHref, reduced, suggestions, nextCity } = props;
  const [held, setHeld] = useState(false);
  const [hideUi, setHideUi] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string>();
  const [dragY, setDragY] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const press = useRef<{ id: number; x: number; y: number; t: number } | null>(null);
  const holdTimer = useRef<number | undefined>(undefined);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const at = Math.min(index, stories.length - 1);
  const story: Story | undefined = ready && !error && at >= 0 ? stories[at] : undefined;
  const src = story?.kind === "stay" ? story.stay.photos[0] : undefined;
  const imgReady = !src || loadedSrc === src;
  const paused = held || userPaused || !imgReady;
  const duration = story?.kind === "hidden" ? SECRET_MS : STAY_MS;

  // Focus the viewer and stop the page behind it from scrolling.
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
      window.clearTimeout(holdTimer.current);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = latest.current;
      if (e.key === "Escape") {
        e.preventDefault();
        v.onClose();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        v.onNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        v.onPrev();
      } else if (e.key === " " && !(e.target instanceof Element && e.target.closest("button, a"))) {
        e.preventDefault();
        setUserPaused((p) => !p);
      } else if (e.key === "Tab") {
        trapFocus(e, root.current);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Fetch the next photo while this one plays.
  useEffect(() => {
    const next = stories[index + 1];
    if (next?.kind === "stay" && next.stay.photos[0]) new Image().src = next.stay.photos[0];
  }, [stories, index]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    setHeld(true);
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => setHideUi(true), 240);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    setDragY(Math.max(0, e.clientY - p.y));
  };
  const release = () => {
    press.current = null;
    window.clearTimeout(holdTimer.current);
    setHeld(false);
    setHideUi(false);
    setDragY(0);
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    const dt = performance.now() - p.t;
    const width = e.currentTarget.getBoundingClientRect();
    release();
    if (dy > 90 && dy > Math.abs(dx)) props.onClose();
    else if (dt < 300 && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      if (e.clientX - width.left < width.width / 2) props.onPrev();
      else props.onNext();
    } else if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && dt < 700) {
      if (dx < 0) props.onNext();
      else props.onPrev();
    }
  };
  const onFillEnd = (e: ReactAnimationEvent) => {
    if (e.animationName === "d2-fill") props.onNext();
  };

  let slide: ReactNode;
  let bottom: ReactNode = null;
  let announce = "";
  if (error) {
    slide = (
      <div className="d2-slide d2-slide--note">
        <p className="d2-note-big">Stays in {city} didn't load.</p>
        <p>{error}</p>
        <button type="button" className="d2-pill" onClick={() => window.location.reload()}>
          <RotateCw aria-hidden="true" /> Try again
        </button>
      </div>
    );
    announce = error;
  } else if (!ready) {
    slide = (
      <div className="d2-slide d2-slide--note">
        <span className="d2-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <p className="d2-note-big">Loading stays in {city}</p>
      </div>
    );
    announce = `Loading stays in ${city}`;
  } else if (!story) {
    slide = (
      <div className="d2-slide d2-slide--note">
        <p className="d2-note-big">
          No stays in {city} at {euros(budget)} for these dates.
        </p>
        {suggestions.length > 0 && (
          <>
            <p>Try another budget:</p>
            <div className="d2-chips">
              {suggestions.map((b) => (
                <button key={b} type="button" className="d2-chip" onClick={() => props.onBudget(b)}>
                  {euros(b)}
                </button>
              ))}
            </div>
          </>
        )}
        {nextCity && (
          <button type="button" className="d2-pill" onClick={props.onNext}>
            Go to {nextCity} <ChevronRight aria-hidden="true" />
          </button>
        )}
      </div>
    );
    announce = `No stays in ${city} at ${euros(budget)}`;
  } else if (story.kind === "stay") {
    const stay = story.stay;
    slide = (
      <div className="d2-slide">
        {src ? (
          <img
            key={src}
            className="d2-photo"
            src={src}
            alt={`${stay.name}, ${stay.area}`}
            draggable={false}
            onLoad={() => setLoadedSrc(src)}
            onError={() => setLoadedSrc(src)}
          />
        ) : (
          <div className="d2-photo" />
        )}
        <div className="d2-shade" />
      </div>
    );
    bottom = (
      <div className="d2-v-bottom">
        <div className="d2-v-stickers">
          <p className="d2-v-price">
            {stay.instant && (
              <s>
                <span className="d2-vh">Usually </span>
                {euros(stay.listTotal)}
              </s>
            )}
            <b>{euros(stay.payTotal)}</b>
            <span>for {yourNights(nights)}</span>
          </p>
          {stay.instant ? (
            <span className="d2-sticker d2-sticker--flag">Instant deal</span>
          ) : (
            <span className="d2-sticker">Fits your budget</span>
          )}
          {stay.dealLabel && <span className="d2-sticker d2-sticker--sun d2-sticker--tilt">{stay.dealLabel}</span>}
        </div>
        <h2 className="d2-v-name">{stay.name}</h2>
        <p className="d2-v-meta">
          {stay.roomTypeName} for {stay.sleeps} in {stay.area}
        </p>
        <p className="d2-v-meta">{stayFacts(stay)}</p>
        <Link className="d2-v-cta" to={stay.href}>
          See this stay
        </Link>
      </div>
    );
    announce = `${at + 1} of ${stories.length}: ${stay.name}, ${euros(stay.payTotal)}`;
  } else {
    const h = story.deal;
    slide = (
      <div className="d2-slide d2-slide--secret">
        <span className="d2-secret-mark" aria-hidden="true">
          ?
        </span>
        <h2 className="d2-secret-title">
          {hiddenTitle(h)} may take {euros(h.offerTotal)} for {yourNights(nights)}.
        </h2>
        <p className="d2-secret-text">
          {h.savePercentAtLeast > 0 ? `That's at least ${h.savePercentAtLeast}% off its price. ` : ""}Its name and photos stay hidden until the owner
          says yes.
        </p>
      </div>
    );
    bottom = (
      <div className="d2-v-bottom">
        <div className="d2-v-stickers">
          <span className="d2-sticker d2-sticker--sun">Hidden deal</span>
        </div>
        <Link className="d2-v-cta" to={resultsHref}>
          Find it in the results
        </Link>
      </div>
    );
    announce = `${at + 1} of ${stories.length}: hidden deal, ${hiddenTitle(h)}`;
  }

  // Laptop side cards: the stories either side of this one, or the city before or after when at an end.
  let prevPeek: Peek | undefined;
  let nextPeek: Peek | undefined;
  if (story) {
    prevPeek = at > 0 ? peekOf(stories[at - 1], "Previous") : props.prevDest && cityPeek(props.prevDest, "Previous city");
    nextPeek = at < stories.length - 1 ? peekOf(stories[at + 1], "Up next") : props.nextDest && cityPeek(props.nextDest, "Next city");
  } else if (ready && !error && props.nextDest) {
    nextPeek = cityPeek(props.nextDest, "Next city");
  }

  const frameClass = ["d2-frame", story ? "" : "is-light", hideUi ? "is-holding" : "", dragY > 0 ? "is-dragging" : ""].filter(Boolean).join(" ");
  const frameStyle: CSSProperties | undefined =
    dragY > 0 ? { transform: `translateY(${dragY}px) scale(${Math.max(0.88, 1 - dragY / 1200)})` } : undefined;

  return (
    <div ref={root} className="d2-viewer" role="dialog" aria-modal="true" aria-label={`Stays in ${city}`}>
      <button type="button" className="d2-v-arrow" aria-label="Previous stay" onClick={props.onPrev}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <PeekCard peek={prevPeek} side="prev" onClick={props.onPrev} />

      <div className={frameClass} style={frameStyle}>
        {slide}
        {story && (
          <div
            className="d2-tap"
            aria-hidden="true"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={release}
          />
        )}

        <div className="d2-v-top">
          {story && (
            <div className="d2-segs" aria-hidden="true">
              {stories.map((_, i) => {
                const on = i === at;
                const state = i < at || (on && reduced) ? " is-done" : on ? " is-on" : "";
                return (
                  <span key={i} className="d2-seg">
                    <span
                      key={on ? `on-${run}` : "off"}
                      className={`d2-seg-fill${state}`}
                      style={
                        on && !reduced
                          ? { animationDuration: `${duration}ms`, animationPlayState: paused ? "paused" : "running" }
                          : undefined
                      }
                      onAnimationEnd={on && !reduced ? onFillEnd : undefined}
                    />
                  </span>
                );
              })}
            </div>
          )}
          <div className="d2-v-head">
            {dest && <img className="d2-v-avatar" src={cityPhoto(dest, 96)} alt="" />}
            <span className="d2-v-city">{city}</span>
            {story && (
              <span className="d2-v-count">
                {at + 1} of {stories.length}
              </span>
            )}
            <span className="d2-v-gap" />
            {story && !reduced && (
              <button type="button" className="d2-v-icon" aria-label={userPaused ? "Play" : "Pause"} onClick={() => setUserPaused((p) => !p)}>
                {userPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </button>
            )}
            <button ref={closeRef} type="button" className="d2-v-icon" aria-label="Close stories" onClick={props.onClose}>
              <X aria-hidden="true" />
            </button>
          </div>
        </div>

        {bottom}
      </div>

      <PeekCard peek={nextPeek} side="next" onClick={props.onNext} />
      <button type="button" className="d2-v-arrow" aria-label="Next stay" onClick={props.onNext}>
        <ChevronRight aria-hidden="true" />
      </button>
      <p className="d2-vh" role="status">
        {announce}
      </p>
    </div>
  );
}

type Peek = { dir: string; title: string; price?: string; img?: string; secret?: boolean };

/** A side card's content. Hidden deals show only their anonymous description, never a photo or name. */
function peekOf(s: Story, dir: string): Peek {
  if (s.kind === "stay") return { dir, title: s.stay.name, price: euros(s.stay.payTotal), img: s.stay.photos[0] && photo(s.stay.photos[0], 480) };
  return { dir, title: hiddenTitle(s.deal), price: euros(s.deal.offerTotal), secret: true };
}

const cityPeek = (d: Destination, dir: string): Peek => ({ dir, title: d.city, img: cityPhoto(d, 480) });

/**
 * The dimmed card either side of the current story on a laptop. Clicking it moves there; keyboard users have the
 * arrow buttons and arrow keys, so the card stays out of the tab order. An empty slot keeps the story centred.
 */
function PeekCard({ peek, side, onClick }: { peek: Peek | undefined; side: "prev" | "next"; onClick: () => void }) {
  if (!peek) return <span className={`d2-peek d2-peek--${side} is-empty`} aria-hidden="true" />;
  return (
    <button type="button" tabIndex={-1} aria-hidden="true" className={`d2-peek d2-peek--${side}${peek.secret ? " is-secret" : ""}`} onClick={onClick}>
      {peek.img ? (
        <img className="d2-peek-img" src={peek.img} alt="" draggable={false} loading="lazy" />
      ) : (
        peek.secret && <span className="d2-peek-mark">?</span>
      )}
      <span className="d2-peek-text">
        <span className="d2-peek-dir">{peek.dir}</span>
        <b className="d2-peek-title">{peek.title}</b>
        {peek.price && <span className="d2-peek-price">{peek.price}</span>}
      </span>
    </button>
  );
}
