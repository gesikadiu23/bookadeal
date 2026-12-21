// Design 3, "Swipe to bid": one stay at a time. Swipe right to offer your price, left to skip.
// An instant deal (the owner already said yes to the budget) is a match; other stays go to a shortlist.
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "./design3.css";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
  type SetStateAction,
} from "react";
import { Link, useNavigate } from "react-router";
import {
  BookmarkPlus,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Info,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Star,
  Undo2,
  X,
} from "lucide-react";
import { budgetChoices, euros, photo, useShowcase, type ShowcaseHidden, type ShowcaseSearch, type ShowcaseStay } from "./showcase";
import { dateRange, plural } from "../lib/format";

type Dir = "left" | "right";

/** One card in the stack: a bookable stay, an anonymous hidden deal, or the break between "at your price" and the rest. */
type Item =
  | { kind: "stay"; key: string; stay: ShowcaseStay; extra: boolean }
  | { kind: "mystery"; key: string; deal: ShowcaseHidden }
  | { kind: "divider"; key: string; before: number; after: number; over: number };

interface Kept {
  stay: ShowcaseStay;
  nights: number;
}

interface Step {
  index: number;
  /** The stay id this swipe added to the shortlist, so undo can take it off again. */
  added?: number;
}

interface CardHandle {
  fling: (dir: Dir) => void;
}

/** Deals first (best rated), a hidden deal after every few, then every other stay at its list price. */
function buildDeck(deals: ShowcaseStay[], hidden: ShowcaseHidden[], browse: ShowcaseStay[], budget: number): Item[] {
  const items: Item[] = [];
  const mysteries: Item[] = hidden.map((deal, i) => ({ kind: "mystery", key: `m-${i}`, deal }));
  let m = 0;
  deals.forEach((stay, i) => {
    items.push({ kind: "stay", key: `d-${stay.id}-${i}`, stay, extra: false });
    if (i % 3 === 1 && m < mysteries.length) items.push(mysteries[m++]);
  });
  while (m < mysteries.length) items.push(mysteries[m++]);

  const inDeals = new Set(deals.map((d) => d.id));
  const rest = browse.filter((s) => !inDeals.has(s.id));
  if (rest.length) {
    items.push({
      kind: "divider",
      key: "divider",
      before: items.length,
      after: rest.length,
      over: rest.filter((s) => s.payTotal > budget).length,
    });
    rest.forEach((stay, i) => items.push({ kind: "stay", key: `b-${stay.id}-${i}`, stay, extra: true }));
  }
  return items;
}

function rightAction(item: Item, budget: number): { label: string; icon: "offer" | "keep" | "next" } {
  if (item.kind === "divider") return { label: "Next", icon: "next" };
  if (item.kind === "mystery") return { label: `Offer ${euros(item.deal.offerTotal)}`, icon: "offer" };
  if (item.stay.instant) return { label: `Offer ${euros(budget)}`, icon: "offer" };
  return { label: "Shortlist", icon: "keep" };
}

function cardLabel(item: Item, budget: number): string {
  if (item.kind === "stay") return `${item.stay.name}, ${item.stay.area}, ${item.stay.city}`;
  if (item.kind === "mystery") return `A hidden ${item.deal.typeLabel.toLowerCase()} in ${item.deal.area}`;
  return item.before ? `That's everything at ${euros(budget)}` : `Nothing at ${euros(budget)}`;
}

function joinAnd(parts: string[]): string {
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function useReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

export default function Design3() {
  // A retry remounts the page with the search it had, so the data hook starts over. The shortlist lives out here.
  const [attempt, setAttempt] = useState(0);
  const [initial, setInitial] = useState<ShowcaseSearch>();
  const [kept, setKept] = useState<Kept[]>([]);
  return (
    <SwipeToBid
      key={attempt}
      initial={initial}
      kept={kept}
      setKept={setKept}
      onRetry={(s) => {
        setInitial(s);
        setAttempt((a) => a + 1);
      }}
    />
  );
}

function SwipeToBid({
  initial,
  kept,
  setKept,
  onRetry,
}: {
  initial: ShowcaseSearch | undefined;
  kept: Kept[];
  setKept: Dispatch<SetStateAction<Kept[]>>;
  onRetry: (s: ShowcaseSearch) => void;
}) {
  const { search, update, nights, destinations, deals, hidden, browse, loading, error, resultsHref } = useShowcase(initial);
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<CardHandle>(null);
  const offerRef = useRef<HTMLButtonElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const listHeadRef = useRef<HTMLHeadingElement>(null);

  const budget = search.budget;
  const deck = useMemo(() => buildDeck(deals, hidden, browse, budget), [deals, hidden, browse, budget]);
  const deckKey = `${JSON.stringify(search)}|${deck.map((i) => i.key).join(",")}`;

  const [index, setIndex] = useState(0);
  const [history, setHistory] = useState<Step[]>([]);
  const [details, setDetails] = useState(false);
  const [match, setMatch] = useState<ShowcaseStay | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [bump, setBump] = useState(0);

  // A new search or new results deal a fresh stack.
  const [dealtKey, setDealtKey] = useState(deckKey);
  if (dealtKey !== deckKey) {
    setDealtKey(deckKey);
    setIndex(0);
    setHistory([]);
    setDetails(false);
  }

  // The budget slider moves freely; the search runs once it settles.
  const [draft, setDraft] = useState(budget);
  const [syncedBudget, setSyncedBudget] = useState(budget);
  if (syncedBudget !== budget) {
    setSyncedBudget(budget);
    setDraft(budget);
  }
  useEffect(() => {
    if (draft === budget) return;
    const t = window.setTimeout(() => update({ budget: draft }), 450);
    return () => window.clearTimeout(t);
  }, [draft, budget, update]);

  const choices = useMemo(() => [...new Set([...budgetChoices(nights), budget])].sort((a, b) => a - b), [nights, budget]);
  const min = Math.min(choices[0], draft);
  const max = Math.max(choices[choices.length - 1], draft);
  const t = max > min ? (draft - min) / (max - min) : 0;

  const onPull = useCallback((p: number, dragging: boolean) => {
    const el = rootRef.current;
    if (!el) return;
    el.style.setProperty("--pull", p.toFixed(3));
    el.style.setProperty("--pull-abs", Math.abs(p).toFixed(3));
    el.toggleAttribute("data-dragging", dragging);
  }, []);

  const decide = useCallback(
    (key: string, dir: Dir) => {
      const item = deck[index];
      if (!item || item.key !== key) return;
      setDetails(false);
      if (dir === "right" && item.kind === "mystery") {
        navigate(resultsHref);
        return;
      }
      let added: number | undefined;
      let said = "";
      if (item.kind === "stay") {
        const s = item.stay;
        if (dir === "right") {
          if (!kept.some((k) => k.stay.id === s.id)) added = s.id;
          setKept((list) => [{ stay: s, nights }, ...list.filter((k) => k.stay.id !== s.id)]);
          if (s.instant) setMatch(s);
          else setBump((b) => b + 1);
          said = s.instant ? `It's a deal: ${s.name} for ${euros(s.payTotal)}.` : `${s.name} is on your shortlist.`;
        } else said = `Skipped ${s.name}.`;
      } else if (item.kind === "mystery") said = "Skipped a hidden deal.";
      const next = deck[index + 1];
      setAnnounce(`${said} ${next ? `Next: ${cardLabel(next, budget)}.` : "That was the last one."}`.trim());
      setHistory((h) => [...h, { index, added }]);
      setIndex(index + 1);
    },
    [deck, index, kept, nights, budget, navigate, resultsHref, setKept],
  );

  // Once the next card is on top, the room and the cards beneath settle back (before paint, so nothing jumps).
  useLayoutEffect(() => {
    onPull(0, false);
  }, [index, dealtKey, onPull]);

  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setIndex(last.index);
    setDetails(false);
    if (last.added !== undefined) setKept((list) => list.filter((k) => k.stay.id !== last.added));
    const back = deck[last.index];
    if (back) setAnnounce(`Back to ${cardLabel(back, budget)}.`);
  };

  const restart = () => {
    setIndex(0);
    setHistory([]);
    setDetails(false);
  };

  const openDrawer = () => {
    setDrawer(true);
    window.requestAnimationFrame(() => listHeadRef.current?.focus());
  };
  const closeDrawer = useCallback(() => {
    setDrawer(false);
    toggleRef.current?.focus();
  }, []);

  const closeMatch = () => {
    setMatch(null);
    window.requestAnimationFrame(() => offerRef.current?.focus());
  };

  // ← and → swipe the top card, unless a field that uses the arrow keys has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (match || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, select, textarea, [contenteditable='true']")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (!topRef.current) return;
        e.preventDefault();
        topRef.current.fling(e.key === "ArrowRight" ? "right" : "left");
      } else if (e.key === "Escape") {
        if (drawer) closeDrawer();
        else setDetails(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [match, drawer, closeDrawer]);

  const instantCount = deals.filter((d) => d.instant).length;
  const listCount = deals.length - instantCount;
  const extraCount = deck.filter((i) => i.kind === "stay" && i.extra).length;
  const tallyParts = [
    instantCount ? plural(instantCount, "instant deal") : "",
    listCount ? `${plural(listCount, "stay")} at about that price` : "",
    hidden.length ? plural(hidden.length, "hidden deal") : "",
  ].filter(Boolean);

  const topItem = !loading && !error ? deck[index] : undefined;
  const visible = topItem ? deck.slice(index, index + 3) : [];
  const right = topItem ? rightAction(topItem, budget) : null;
  const moreId = topItem ? `d3-more-${topItem.key}` : undefined;
  const raise = choices.filter((c) => c > budget).slice(0, 3);
  const city = search.city;

  return (
    <div className="d3" ref={rootRef}>
      <div className="d3-glow is-left" aria-hidden="true" />
      <div className="d3-glow is-right" aria-hidden="true" />

      <header className="d3-top">
        <Link to="/" className="d3-logo">
          bookadeal
        </Link>
        <button
          ref={toggleRef}
          type="button"
          className="d3-sl-toggle"
          aria-expanded={drawer}
          aria-controls="d3-shortlist"
          onClick={() => (drawer ? closeDrawer() : openDrawer())}
        >
          <Bookmark aria-hidden="true" />
          <span className="d3-sl-toggle-text">Shortlist</span>
          <span className="d3-count" key={bump} aria-hidden="true">
            {kept.length}
          </span>
          <span className="d3-sr">, {plural(kept.length, "stay")}</span>
        </button>
      </header>

      <main className="d3-shell">
        <section className="d3-controls" aria-label="Your search">
          <div className="d3-intro">
            <h1>Swipe right to offer your price, left to skip.</h1>
            <p>If the owner has already said yes to your price, it's a deal on the spot.</p>
          </div>

          <div className="d3-budget">
            <p className="d3-label" id="d3-price-label">
              Your price for {plural(nights, "night")}
            </p>
            <output className="d3-budget-value" htmlFor="d3-range" style={{ "--t": t } as CSSProperties} aria-hidden="true">
              {euros(draft)}
            </output>
            <input
              id="d3-range"
              className="d3-range"
              type="range"
              min={min}
              max={max}
              step={10}
              value={draft}
              aria-labelledby="d3-price-label"
              aria-valuetext={euros(draft)}
              style={{ "--t": t } as CSSProperties}
              onChange={(e) => setDraft(Number(e.target.value))}
            />
            <div className="d3-chips" role="group" aria-labelledby="d3-price-label">
              {choices.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="d3-chip"
                  aria-pressed={c === budget}
                  onClick={() => {
                    setDraft(c);
                    update({ budget: c });
                  }}
                >
                  {euros(c)}
                </button>
              ))}
            </div>
          </div>

          <div className="d3-place">
            <label className="d3-label" htmlFor="d3-city">
              Where
            </label>
            <div className="d3-city">
              <span aria-hidden="true">{city || "Loading places"}</span>
              <ChevronDown aria-hidden="true" />
              <select id="d3-city" value={city} disabled={!destinations.length} onChange={(e) => update({ city: e.target.value })}>
                {destinations.map((d) => (
                  <option key={d.city} value={d.city}>
                    {d.city}, {plural(d.propertyCount, "stay")}
                  </option>
                ))}
              </select>
            </div>
            <p className="d3-when">
              {dateRange(search.checkIn, search.checkOut)}, {plural(nights, "night")}
            </p>
          </div>

          <div className="d3-guests" role="group" aria-label="Guests">
            <button
              type="button"
              aria-label="Fewer guests"
              disabled={search.guests <= 1}
              onClick={() => update({ guests: search.guests - 1 })}
            >
              <Minus aria-hidden="true" />
            </button>
            <span aria-live="polite">{plural(search.guests, "guest")}</span>
            <button
              type="button"
              aria-label="More guests"
              disabled={search.guests >= 8}
              onClick={() => update({ guests: search.guests + 1 })}
            >
              <Plus aria-hidden="true" />
            </button>
          </div>

          <p className="d3-tally">
            {loading || error || !city
              ? " "
              : tallyParts.length
                ? `At ${euros(budget)} in ${city}: ${joinAnd(tallyParts)}.${extraCount ? ` Then ${plural(extraCount, "more stay")} at their own price.` : ""}`
                : `Nothing in ${city} at ${euros(budget)}.${extraCount ? ` You can still swipe through ${plural(extraCount, "stay")} at their own price.` : ""}`}
          </p>
          <Link className="d3-list-link" to={resultsHref}>
            See these stays as a list
          </Link>
        </section>

        <section className="d3-stage" aria-label="Stays">
          {error ? (
            <div className="d3-panel is-error" role="alert">
              <h2>The stays didn't load</h2>
              <p>{error}</p>
              <button type="button" className="d3-solid" onClick={() => onRetry(search)}>
                <RotateCcw aria-hidden="true" /> Try again
              </button>
            </div>
          ) : loading ? (
            <div className="d3-dealing" role="status">
              <i />
              <i />
              <i />
              <p>
                Finding stays{city ? ` in ${city}` : ""} at {euros(budget)}
              </p>
            </div>
          ) : !topItem ? (
            <EndPanel
              empty={deck.length === 0}
              city={city}
              budget={budget}
              nights={nights}
              extra={extraCount > 0}
              keptCount={kept.length}
              choices={choices.filter((c) => c !== budget)}
              places={destinations.filter((d) => d.city !== city).slice(0, 4)}
              resultsHref={resultsHref}
              onBudget={(b) => update({ budget: b })}
              onCity={(c) => update({ city: c })}
              onRestart={restart}
              onOpenList={openDrawer}
            />
          ) : (
            <>
              <div className="d3-stack">
                {visible
                  .map((item, depth) => ({ item, depth }))
                  .reverse()
                  .map(({ item, depth }) => (
                    <Card
                      key={item.key}
                      ref={depth === 0 ? topRef : undefined}
                      item={item}
                      depth={depth}
                      budget={budget}
                      nights={nights}
                      city={city}
                      raise={raise}
                      onBudget={(b) => update({ budget: b })}
                      details={depth === 0 && details}
                      onDetails={setDetails}
                      onDecide={decide}
                      onPull={onPull}
                      reduced={reduced}
                    />
                  ))}
              </div>

              <div className="d3-actions">
                {topItem.kind !== "divider" && (
                  <button type="button" className="d3-act is-skip" onClick={() => topRef.current?.fling("left")}>
                    <span className="d3-act-disc">
                      <X aria-hidden="true" />
                    </span>
                    <span className="d3-act-label">Skip</span>
                  </button>
                )}
                {topItem.kind === "stay" && (
                  <button
                    type="button"
                    className="d3-act is-info"
                    aria-expanded={details}
                    aria-controls={moreId}
                    onClick={() => setDetails((d) => !d)}
                  >
                    <span className="d3-act-disc">
                      <Info aria-hidden="true" />
                    </span>
                    <span className="d3-act-label">{details ? "Hide details" : "Details"}</span>
                  </button>
                )}
                {right && (
                  <button ref={offerRef} type="button" className="d3-act is-offer" onClick={() => topRef.current?.fling("right")}>
                    <span className="d3-act-disc">
                      {right.icon === "offer" ? (
                        <HandCoins aria-hidden="true" />
                      ) : right.icon === "keep" ? (
                        <BookmarkPlus aria-hidden="true" />
                      ) : (
                        <ChevronRight aria-hidden="true" />
                      )}
                    </span>
                    <span className="d3-act-label">{right.label}</span>
                  </button>
                )}
              </div>

              <div className="d3-progress">
                <span>
                  {index + 1} of {deck.length}
                </span>
                <span className="d3-hint is-keys">
                  Drag the card, or press <kbd>←</kbd> and <kbd>→</kbd>
                </span>
                <span className="d3-hint is-touch">Drag the card left or right</span>
                <button type="button" className="d3-undo" disabled={!history.length} onClick={undo}>
                  <Undo2 aria-hidden="true" /> Undo
                </button>
              </div>
            </>
          )}
        </section>

        <aside id="d3-shortlist" className="d3-shortlist" data-open={drawer || undefined} aria-labelledby="d3-sl-title">
          <div className="d3-sl-head">
            <h2 id="d3-sl-title" ref={listHeadRef} tabIndex={-1}>
              Shortlist
            </h2>
            <span className="d3-sl-n">{kept.length}</span>
            <button type="button" className="d3-sl-close" aria-label="Close shortlist" onClick={closeDrawer}>
              <X aria-hidden="true" />
            </button>
          </div>
          {kept.length === 0 ? (
            <p className="d3-sl-empty">Swipe right on a stay and it waits here, ready to book.</p>
          ) : (
            <ul className="d3-sl-list">
              {kept.map(({ stay, nights: n }) => (
                <li key={stay.id}>
                  <Link to={stay.href} className="d3-sl-item">
                    {stay.photos[0] ? <img src={photo(stay.photos[0], 200)} alt="" draggable={false} /> : <span className="d3-sl-noimg" />}
                    <span className="d3-sl-name">{stay.name}</span>
                    <span className="d3-sl-where">
                      {stay.area}, {stay.city}
                    </span>
                    <span className="d3-sl-price">
                      {euros(stay.payTotal)} for {plural(n, "night")}
                      {stay.instant && <em>Instant deal</em>}
                    </span>
                  </Link>
                  <button
                    type="button"
                    className="d3-sl-remove"
                    aria-label={`Remove ${stay.name}`}
                    onClick={() => setKept((list) => list.filter((k) => k.stay.id !== stay.id))}
                  >
                    <X aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
        {drawer && <button type="button" className="d3-scrim" aria-label="Close shortlist" tabIndex={-1} onClick={closeDrawer} />}
      </main>

      <p className="d3-sr" role="status">
        {announce}
      </p>

      {match && <Match stay={match} nights={nights} onClose={closeMatch} />}
    </div>
  );
}

interface CardProps {
  item: Item;
  depth: number;
  budget: number;
  nights: number;
  city: string;
  raise: number[];
  onBudget: (b: number) => void;
  details: boolean;
  onDetails: Dispatch<SetStateAction<boolean>>;
  onDecide: (key: string, dir: Dir) => void;
  onPull: (p: number, dragging: boolean) => void;
  reduced: boolean;
  ref?: Ref<CardHandle>;
}

interface Drag {
  id: number;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  live: boolean;
  vx: number;
  lastX: number;
  lastT: number;
}

/** A card in the stack. Only the top one (depth 0) can be dragged; the two under it peek out and wait. */
function Card({ item, depth, budget, nights, city, raise, onBudget, details, onDetails, onDecide, onPull, reduced, ref }: CardProps) {
  const el = useRef<HTMLElement>(null);
  const drag = useRef<Drag | null>(null);
  const gone = useRef(false);
  const suppressClick = useRef(false);
  const timer = useRef(0);
  const decideRef = useRef(onDecide);
  const [pi, setPi] = useState(0);
  const top = depth === 0;

  useLayoutEffect(() => {
    decideRef.current = onDecide;
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const pose = useCallback((dx: number, dy: number, transition: string): number => {
    const node = el.current;
    if (!node) return 0;
    const w = node.offsetWidth || 1;
    node.style.transition = transition;
    node.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${(dx / w) * 12}deg)`;
    const p = Math.max(-1, Math.min(1, dx / (w * 0.4)));
    node.style.setProperty("--right", Math.max(0, p).toFixed(3));
    node.style.setProperty("--left", Math.max(0, -p).toFixed(3));
    return p;
  }, []);

  const fly = useCallback(
    (dir: Dir, dy = 0) => {
      if (gone.current) return;
      gone.current = true;
      const key = item.key;
      const node = el.current;
      if (reduced || !node) {
        decideRef.current(key, dir);
        return;
      }
      const s = dir === "right" ? 1 : -1;
      const x = s * (window.innerWidth * 0.6 + node.offsetWidth);
      node.style.transition = "transform 420ms cubic-bezier(.25,.6,.4,1)";
      node.style.transform = `translate3d(${x}px, ${dy + 40}px, 0) rotate(${s * 26}deg)`;
      node.style.setProperty("--right", s > 0 ? "1" : "0");
      node.style.setProperty("--left", s < 0 ? "1" : "0");
      onPull(s, false);
      timer.current = window.setTimeout(() => decideRef.current(key, dir), 300);
    },
    [item.key, reduced, onPull],
  );

  useImperativeHandle(ref, () => ({ fling: (dir: Dir) => fly(dir) }), [fly]);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (gone.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as Element).closest("a, select, input, [data-nodrag]")) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, live: false, vx: 0, lastX: e.clientX, lastT: e.timeStamp };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.live) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      d.live = true;
      try {
        el.current?.setPointerCapture(e.pointerId);
      } catch {
        // The pointer may already be gone; the drag still works while it's over the card.
      }
    }
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) d.vx = (e.clientX - d.lastX) / dt;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    d.dx = dx;
    d.dy = dy * 0.35;
    onPull(pose(d.dx, d.dy, "none"), true);
  };

  const end = (e: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.live) return;
    suppressClick.current = true;
    window.setTimeout(() => (suppressClick.current = false), 0);
    const w = el.current?.offsetWidth ?? 320;
    const vx = e.timeStamp - d.lastT > 90 ? 0 : d.vx;
    const flick = Math.abs(vx) > 0.55 && Math.sign(vx) === Math.sign(d.dx) && Math.abs(d.dx) > 40;
    if (!cancelled && (Math.abs(d.dx) > w * 0.33 || flick)) {
      fly(d.dx > 0 ? "right" : "left", d.dy);
    } else {
      pose(0, 0, reduced ? "transform 160ms ease-out" : "transform 560ms cubic-bezier(.2,1.5,.35,1)");
      onPull(0, false);
    }
  };

  const onClickCapture = (e: ReactMouseEvent) => {
    if (!suppressClick.current) return;
    e.preventDefault();
    e.stopPropagation();
  };

  const right = rightAction(item, budget);

  return (
    <article
      ref={el}
      className="d3-card"
      data-kind={item.kind}
      data-depth={depth}
      aria-hidden={top ? undefined : true}
      inert={!top}
      aria-label={top ? cardLabel(item, budget) : undefined}
      onPointerDown={top ? onPointerDown : undefined}
      onPointerMove={top ? onPointerMove : undefined}
      onPointerUp={top ? (e) => end(e, false) : undefined}
      onPointerCancel={top ? (e) => end(e, true) : undefined}
      onClickCapture={top ? onClickCapture : undefined}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="d3-face">
        {item.kind === "stay" && (
          <StayFace
            stay={item.stay}
            extra={item.extra}
            budget={budget}
            nights={nights}
            pi={pi}
            setPi={setPi}
            details={details}
            onDetails={onDetails}
            moreId={`d3-more-${item.key}`}
          />
        )}
        {item.kind === "mystery" && <MysteryFace deal={item.deal} nights={nights} />}
        {item.kind === "divider" && (
          <DividerFace item={item} budget={budget} nights={nights} city={city} raise={raise} onBudget={onBudget} />
        )}
        <span className="d3-stamp is-right" aria-hidden="true">
          {right.label}
        </span>
        <span className="d3-stamp is-left" aria-hidden="true">
          {item.kind === "divider" ? "Next" : "Skip"}
        </span>
      </div>
    </article>
  );
}

function Stars({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="d3-stars" role="img" aria-label={`${n}-star`}>
      {Array.from({ length: n }, (_, i) => (
        <Star key={i} aria-hidden="true" />
      ))}
    </span>
  );
}

function StayFace({
  stay,
  extra,
  budget,
  nights,
  pi,
  setPi,
  details,
  onDetails,
  moreId,
}: {
  stay: ShowcaseStay;
  extra: boolean;
  budget: number;
  nights: number;
  pi: number;
  setPi: (i: number) => void;
  details: boolean;
  onDetails: Dispatch<SetStateAction<boolean>>;
  moreId: string;
}) {
  const n = stay.photos.length;
  const src = n ? stay.photos[pi % n] : "";
  const diff = Math.round(stay.payTotal - budget);

  return (
    <>
      <div className="d3-photo">
        {src ? (
          <img src={src} alt={`${stay.name}, photo ${(pi % n) + 1} of ${n}`} draggable={false} decoding="async" />
        ) : (
          <span className="d3-nophoto" aria-hidden="true">
            {stay.typeLabel}
          </span>
        )}
        {n > 1 && (
          <>
            <div className="d3-ticks" aria-hidden="true">
              {stay.photos.map((_, i) => (
                <i key={i} data-on={i === pi % n || undefined} />
              ))}
            </div>
            <button type="button" className="d3-zone is-prev" aria-label="Previous photo" onClick={() => setPi((pi - 1 + n) % n)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" className="d3-zone is-next" aria-label="Next photo" onClick={() => setPi((pi + 1) % n)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </>
        )}
        {stay.instant && (
          <span className="d3-badge">
            Instant deal{stay.savings > 0 && <small>save {euros(stay.savings)}</small>}
          </span>
        )}
      </div>

      <div className="d3-paper">
        <h2 className="d3-name">{stay.name}</h2>
        <p className="d3-where">
          <span>
            <MapPin aria-hidden="true" />
            {stay.area}, {stay.city}
          </span>
          <Stars n={stay.stars} />
          {stay.rating > 0 ? (
            <span className="d3-score">
              <b>{stay.rating.toFixed(1)}</b> {plural(stay.reviewCount, "review")}
            </span>
          ) : (
            <span className="d3-score">No reviews yet</span>
          )}
        </p>
        <p className="d3-room">
          {stay.roomTypeName}, sleeps {stay.sleeps}
        </p>
        {stay.facilities.length > 0 && (
          <ul className="d3-facts" aria-label="Facilities">
            {stay.facilities.slice(0, 3).map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        )}
        <div className={stay.instant ? "d3-price is-deal" : "d3-price"}>
          {stay.instant ? (
            <>
              <span className="d3-sr">List price</span>
              <s>{euros(stay.listTotal)}</s>
              <span className="d3-sr">, your price</span>
              <strong>{euros(stay.payTotal)}</strong>
              <span className="d3-price-note">your price for {plural(nights, "night")}</span>
            </>
          ) : (
            <>
              <strong>{euros(stay.payTotal)}</strong>
              <span className="d3-price-note">
                list price for {plural(nights, "night")}
                {extra && diff > 0 && <em>{euros(diff)} over your {euros(budget)}</em>}
                {extra && diff < 0 && <em>{euros(-diff)} under your {euros(budget)}</em>}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="d3-more" id={moreId} data-open={details || undefined} aria-hidden={!details} inert={!details}>
        <button type="button" className="d3-more-close" aria-label="Close details" onClick={() => onDetails(false)}>
          <X aria-hidden="true" />
        </button>
        <h3>
          {stay.typeLabel} in {stay.area}
        </h3>
        {stay.summary && <p className="d3-more-summary">{stay.summary}</p>}
        <dl className="d3-more-facts">
          <div>
            <dt>Room</dt>
            <dd>
              {stay.roomTypeName}, sleeps {stay.sleeps}
            </dd>
          </div>
          <div>
            <dt>Reviews</dt>
            <dd>{stay.rating > 0 ? `${stay.rating.toFixed(1)} out of 10 from ${plural(stay.reviewCount, "review")}` : "No reviews yet"}</dd>
          </div>
          <div>
            <dt>Price</dt>
            <dd>
              {euros(stay.payTotal)} for {plural(nights, "night")}
              {stay.instant && `, down from ${euros(stay.listTotal)}`}
            </dd>
          </div>
        </dl>
        {stay.facilities.length > 0 && (
          <ul className="d3-more-list" aria-label="Facilities">
            {stay.facilities.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        )}
        <Link to={stay.href} className="d3-more-link">
          Open the listing
        </Link>
      </div>
    </>
  );
}

function MysteryFace({ deal, nights }: { deal: ShowcaseHidden; nights: number }) {
  return (
    <>
      <div className="d3-envelope">
        <span className="d3-envelope-type" aria-hidden="true">
          {deal.typeLabel}
        </span>
        <span className="d3-seal" aria-hidden="true">
          ?
        </span>
        <span className="d3-badge is-hidden">Hidden deal</span>
      </div>
      <div className="d3-paper">
        <h2 className="d3-name">
          A hidden {deal.typeLabel.toLowerCase()} in {deal.area}
        </h2>
        <p className="d3-where">
          <span>
            <MapPin aria-hidden="true" />
            {deal.area}, {deal.city}
          </span>
          <Stars n={deal.stars} />
          {deal.rating > 0 && (
            <span className="d3-score">
              <b>{deal.rating.toFixed(1)}</b> rated
            </span>
          )}
        </p>
        <p className="d3-room">{deal.roomTypeName}</p>
        <p className="d3-mystery-note">
          Its name and photos show once the owner says yes. Offers go out from the full search, which opens when you swipe right.
        </p>
        <div className="d3-price is-deal">
          <strong>{euros(deal.offerTotal)}</strong>
          <span className="d3-price-note">
            the owner may accept this for {plural(nights, "night")}
            {deal.savePercentAtLeast > 0 && <em>at least {deal.savePercentAtLeast}% under its list price</em>}
          </span>
        </div>
      </div>
    </>
  );
}

function DividerFace({
  item,
  budget,
  nights,
  city,
  raise,
  onBudget,
}: {
  item: Extract<Item, { kind: "divider" }>;
  budget: number;
  nights: number;
  city: string;
  raise: number[];
  onBudget: (b: number) => void;
}) {
  const over =
    item.over === 0 ? "" : item.over === item.after ? `All of them cost more than ${euros(budget)}.` : `${item.over} of them cost more than ${euros(budget)}.`;
  return (
    <div className="d3-divider">
      {item.before > 0 ? (
        <>
          <h2>That's everything at {euros(budget)}</h2>
          <p>
            Next, {plural(item.after, "more stay")} in {city} at their own price. {over}
          </p>
        </>
      ) : (
        <>
          <h2>
            Nothing at {euros(budget)} in {city}
          </h2>
          <p>
            No stay is priced near {euros(budget)} for {plural(nights, "night")}, and no owner has said yes to it yet. Next,{" "}
            {plural(item.after, "stay")} here at their own price.
          </p>
          {raise.length > 0 && (
            <div className="d3-divider-raise" data-nodrag="">
              <p id="d3-raise-label">Or raise your price:</p>
              <div className="d3-chips is-wrap" role="group" aria-labelledby="d3-raise-label">
                {raise.map((b) => (
                  <button key={b} type="button" className="d3-chip" onClick={() => onBudget(b)}>
                    {euros(b)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <p className="d3-divider-go">Swipe either way to go on.</p>
    </div>
  );
}

function EndPanel({
  empty,
  city,
  budget,
  nights,
  extra,
  keptCount,
  choices,
  places,
  resultsHref,
  onBudget,
  onCity,
  onRestart,
  onOpenList,
}: {
  empty: boolean;
  city: string;
  budget: number;
  nights: number;
  extra: boolean;
  keptCount: number;
  choices: number[];
  places: { city: string; propertyCount: number; fromPrice: number }[];
  resultsHref: string;
  onBudget: (b: number) => void;
  onCity: (c: string) => void;
  onRestart: () => void;
  onOpenList: () => void;
}) {
  return (
    <div className="d3-panel is-end">
      {empty ? (
        <>
          <h2>No stays in {city || "this place"} for these dates</h2>
          <p>Nothing is open for {plural(nights, "night")} here, at any price. Try somewhere else.</p>
        </>
      ) : (
        <>
          <h2>{extra ? `That's every stay in ${city}` : `That's every stay in ${city} at ${euros(budget)}`}</h2>
          {keptCount > 0 ? (
            <p>
              You shortlisted {plural(keptCount, "stay")}.{" "}
              <button type="button" className="d3-textbtn" onClick={onOpenList}>
                Open your shortlist
              </button>
            </p>
          ) : (
            <p>Nothing caught your eye? Change your price or the place.</p>
          )}
        </>
      )}

      {!empty && choices.length > 0 && (
        <div className="d3-end-group">
          <h3 id="d3-end-prices">Try another price</h3>
          <div className="d3-chips is-wrap" role="group" aria-labelledby="d3-end-prices">
            {choices.map((c) => (
              <button key={c} type="button" className="d3-chip" onClick={() => onBudget(c)}>
                {euros(c)}
              </button>
            ))}
          </div>
        </div>
      )}

      {places.length > 0 && (
        <div className="d3-end-group">
          <h3>Or somewhere else</h3>
          <ul className="d3-places">
            {places.map((p) => (
              <li key={p.city}>
                <button type="button" onClick={() => onCity(p.city)}>
                  <b>{p.city}</b>
                  <span>
                    {plural(p.propertyCount, "stay")}, from {euros(p.fromPrice)} a night
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="d3-end-actions">
        {!empty && (
          <button type="button" className="d3-solid" onClick={onRestart}>
            <RotateCcw aria-hidden="true" /> Start again
          </button>
        )}
        <Link to={resultsHref} className="d3-textbtn">
          See them as a list
        </Link>
      </div>
    </div>
  );
}

/** The match moment: an instant deal, the owner already said yes to the guest's price. */
function Match({ stay, nights, onClose }: { stay: ShowcaseStay; nights: number; onClose: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    bookRef.current?.focus();
  }, []);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "Tab") return;
    const focusable = boxRef.current?.querySelectorAll<HTMLElement>("a[href], button");
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      ref={boxRef}
      className="d3-match"
      role="dialog"
      aria-modal="true"
      aria-labelledby="d3-match-title"
      aria-describedby="d3-match-text"
      onKeyDown={onKeyDown}
    >
      <div className="d3-match-inner">
        <div className="d3-match-art">
          {stay.photos[0] ? <img src={photo(stay.photos[0], 480)} alt={stay.name} draggable={false} /> : <span className="d3-sl-noimg" />}
          <span className="d3-match-coin" aria-hidden="true">
            {euros(stay.payTotal)}
          </span>
        </div>
        <h2 id="d3-match-title">It's a deal</h2>
        <p id="d3-match-text">
          The owner of {stay.name} already said yes to {euros(stay.payTotal)} for {plural(nights, "night")}.
        </p>
        <dl className="d3-match-prices">
          <div>
            <dt>Listed at</dt>
            <dd>
              <s>{euros(stay.listTotal)}</s>
            </dd>
          </div>
          <div>
            <dt>Yours for</dt>
            <dd>{euros(stay.payTotal)}</dd>
          </div>
          {stay.savings > 0 && (
            <div>
              <dt>You save</dt>
              <dd>{euros(stay.savings)}</dd>
            </div>
          )}
        </dl>
        <div className="d3-match-actions">
          <Link ref={bookRef} to={stay.href} className="d3-match-book">
            Book at {euros(stay.payTotal)}
          </Link>
          <button type="button" className="d3-match-keep" onClick={onClose}>
            Keep swiping
          </button>
        </div>
        <p className="d3-match-note">It's on your shortlist as well.</p>
      </div>
    </div>
  );
}
