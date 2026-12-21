// Design 1, "Feed": a full-screen vertical feed of stays, one per screen. Instant deals drop from their list
// price to the guest's budget as they scroll into view.
import "@fontsource-variable/unbounded";
import "@fontsource-variable/manrope";
import "./design1.css";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import {
  BadgeCheck,
  BedDouble,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  EyeOff,
  Heart,
  Images,
  Lock,
  MapPin,
  Minus,
  Plus,
  Share2,
  X,
} from "lucide-react";
import {
  budgetChoices,
  euros,
  photo,
  useShowcase,
  type ShowcaseHidden,
  type ShowcaseSearch,
  type ShowcaseStay,
} from "./showcase";

type FeedItem =
  | { kind: "stay"; key: string; stay: ShowcaseStay; atBudget: boolean }
  | { kind: "hidden"; key: string; deal: ShowcaseHidden }
  | { kind: "empty"; key: string }
  | { kind: "divider"; key: string; count: number }
  | { kind: "end"; key: string };

type Phase = "list" | "drop" | "done";

/** How long the price takes to fall, and the pause before it starts, in ms. Keep in step with --d1-drop in the CSS. */
const DROP_MS = 1500;
const DROP_DELAY = 450;
const SAVED_KEY = "d1-saved";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const dayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const day = (iso: string) => dayFormat.format(new Date(iso + "T12:00:00"));
const place = (area: string, city: string) => (area && area !== city ? `${area}, ${city}` : city);
/** How a hidden deal is named: by kind and place only, never by its listing. */
function hiddenTitle(deal: ShowcaseHidden) {
  const kind = deal.stars > 0 ? `${deal.stars}-star ${deal.typeLabel.toLowerCase()}` : deal.typeLabel.toLowerCase();
  return `${/^[aeiou]/i.test(kind) ? "An" : "A"} ${kind} in ${place(deal.area, deal.city)}`;
}
/** How many stays and hidden deals the laptop "Up next" list shows at once. */
const UP_NEXT = 7;

export default function Design1() {
  // "Try again" remounts the feed, which reloads everything, and keeps the search the visitor had.
  const [attempt, setAttempt] = useState(0);
  const [initial, setInitial] = useState<Partial<ShowcaseSearch>>();
  return (
    <Feed
      key={attempt}
      initial={initial}
      onRetry={(s) => {
        setInitial(s);
        setAttempt((a) => a + 1);
      }}
    />
  );
}

function Feed({ initial, onRetry }: { initial?: Partial<ShowcaseSearch>; onRetry: (s: ShowcaseSearch) => void }) {
  const { search, update, nights, destinations, deals, hidden, browse, loading, error, resultsHref } = useShowcase(initial);
  const reduced = useReducedMotion();
  const [saved, toggleSaved] = useSaved();
  const [current, setCurrent] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState<string>();
  const feedRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const budgetRef = useRef<HTMLButtonElement>(null);

  const items = useMemo(() => buildItems(deals, hidden, browse), [deals, hidden, browse]);
  const ready = !error && !loading;
  const city = search.city;
  const destination = destinations.find((d) => d.city === city);

  // Which item fills the screen. Drives the price drop, image loading and the desktop backdrop.
  useEffect(() => {
    const feed = feedRef.current;
    if (!ready || !feed) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(Number((e.target as HTMLElement).dataset.index));
      },
      { root: feed, threshold: 0.6 },
    );
    Array.from(feed.children).forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items, ready]);

  useEffect(() => {
    if (loading) setCurrent(0);
  }, [loading]);

  const go = useCallback(
    (i: number, focus = false) => {
      const feed = feedRef.current;
      if (!feed || items.length === 0) return;
      const target = feed.children[Math.max(0, Math.min(items.length - 1, i))] as HTMLElement | undefined;
      if (!target) return;
      feed.scrollTo({ top: target.offsetTop, behavior: reduced ? "auto" : "smooth" });
      if (focus) target.focus({ preventScroll: true });
    },
    [items.length, reduced],
  );

  // Up and down arrows (and Page Up/Down) move one stay at a time.
  useEffect(() => {
    if (!ready || sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        go(current + 1, true);
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        go(current - 1, true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, go, ready, sheetOpen]);

  // Keep the chosen city's tab in view.
  useEffect(() => {
    const box = tabsRef.current;
    const tab = box?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (!box || !tab) return;
    const left = tab.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft || left + tab.offsetWidth > box.scrollLeft + box.clientWidth)
      box.scrollTo({ left: Math.max(0, left - 12), behavior: reduced ? "auto" : "smooth" });
  }, [city, destinations.length, reduced]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(undefined), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  // On wide screens the column sits over a blurred copy of the stay in view (or the last one seen).
  const backdrop = useMemo(() => {
    if (ready) {
      for (let i = Math.min(current, items.length - 1); i >= 0; i--) {
        const it = items[i];
        if (it.kind === "stay" && it.stay.photos[0]) return photo(it.stay.photos[0], 480);
      }
    }
    return destination?.image ? photo(destination.image, 480) : undefined;
  }, [ready, current, items, destination]);

  const share = async (stay: ShowcaseStay) => {
    const url = new URL(stay.href, window.location.origin).toString();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: stay.name, text: `${stay.name}, ${place(stay.area, stay.city)}: ${euros(stay.payTotal)} for ${plural(nights, "night")}`, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setToast("Link copied");
    } catch {
      setToast("Couldn't copy the link. Open the stay to share it.");
    }
  };

  const openSheet = () => setSheetOpen(true);
  const closeSheet = () => {
    setSheetOpen(false);
    budgetRef.current?.focus({ preventScroll: true });
  };

  const otherBudgets = budgetChoices(nights).filter((b) => b !== search.budget);

  return (
    <div className="d1">
      <div className="d1-backdrop" aria-hidden="true">
        {backdrop && <img key={backdrop} src={backdrop} alt="" />}
      </div>

      <h1 className="d1-sr">
        Stays in {city || "Albania"} for {euros(search.budget)}, {plural(nights, "night")}
      </h1>

      <header className="d1-top">
        <div className="d1-cities" ref={tabsRef} role="group" aria-label="Places">
          {destinations.map((d) => (
            <button key={d.city} type="button" className="d1-city" aria-pressed={d.city === city} onClick={() => update({ city: d.city })}>
              {d.city}
            </button>
          ))}
        </div>
        <button ref={budgetRef} type="button" className="d1-budget" aria-haspopup="dialog" onClick={openSheet}>
          <b>{euros(search.budget)}</b>
          <span>for {plural(nights, "night")}</span>
          <span className="d1-sr">. Change budget</span>
        </button>
      </header>

      <main className="d1-stage">
        {error ? (
          <section className="d1-screen" aria-labelledby="d1-error">
            <h2 id="d1-error" className="d1-statement">
              Couldn't load stays
            </h2>
            <p className="d1-lede">{error}</p>
            <div className="d1-actions">
              <button type="button" className="d1-pill d1-pill-solid" onClick={() => onRetry(search)}>
                Try again
              </button>
            </div>
          </section>
        ) : loading ? (
          <section className="d1-screen" aria-busy="true" aria-labelledby="d1-loading">
            {destination?.image && <img className="d1-screen-img" src={photo(destination.image, 900)} alt="" />}
            <h2 id="d1-loading" className="d1-statement">
              {city ? `Finding stays in ${city}` : "Finding stays"}
            </h2>
            <p className="d1-lede">
              {euros(search.budget)} for {plural(nights, "night")}, {plural(search.guests, "guest")}
            </p>
            <span className="d1-sweep" aria-hidden="true" />
          </section>
        ) : (
          <div className="d1-feed" ref={feedRef} role="feed" aria-busy="false" aria-label={`Stays in ${city} for ${euros(search.budget)}`}>
            {items.map((it, i) => {
              const common = { index: i, total: items.length };
              switch (it.kind) {
                case "stay":
                  return (
                    <StayCard
                      key={it.key}
                      {...common}
                      stay={it.stay}
                      atBudget={it.atBudget}
                      active={i === current}
                      near={Math.abs(i - current) <= 2}
                      reduced={reduced}
                      nights={nights}
                      guests={search.guests}
                      budget={search.budget}
                      saved={saved.includes(it.stay.id)}
                      onSave={() => toggleSaved(it.stay.id)}
                      onShare={() => void share(it.stay)}
                    />
                  );
                case "hidden":
                  return <HiddenCard key={it.key} {...common} deal={it.deal} nights={nights} resultsHref={resultsHref} />;
                case "empty":
                  return (
                    <InfoCard key={it.key} {...common} title={`Nothing in ${city} at ${euros(search.budget)} for ${plural(nights, "night")}`}>
                      <p className="d1-lede">Pick another budget and the feed starts again.</p>
                      <div className="d1-actions">
                        {otherBudgets.map((b) => (
                          <button key={b} type="button" className="d1-pill" onClick={() => update({ budget: b })}>
                            {euros(b)}
                          </button>
                        ))}
                      </div>
                      {items.length > 1 && <p className="d1-hint">Or keep scrolling for stays in {city} at their list price.</p>}
                    </InfoCard>
                  );
                case "divider":
                  return (
                    <InfoCard key={it.key} {...common} title={`That's every stay at ${euros(search.budget)} for these dates`}>
                      <p className="d1-lede">
                        Next: {plural(it.count, "more stay", "more stays")} in {city} at their list price.
                      </p>
                      <div className="d1-actions">
                        <button type="button" className="d1-pill" onClick={openSheet}>
                          Change budget
                        </button>
                      </div>
                      <p className="d1-hint" aria-hidden="true">
                        <ChevronDown /> Keep scrolling
                      </p>
                    </InfoCard>
                  );
                case "end":
                  return (
                    <InfoCard key={it.key} {...common} title={`That's everything in ${city} for ${day(search.checkIn)} to ${day(search.checkOut)}`}>
                      <div className="d1-actions">
                        <Link className="d1-pill d1-pill-solid" to={resultsHref}>
                          Open the full search
                        </Link>
                        <button type="button" className="d1-pill" onClick={() => go(0, true)}>
                          Back to the first stay
                        </button>
                      </div>
                      {destinations.length > 1 && (
                        <>
                          <p className="d1-hint">Or try another place:</p>
                          <div className="d1-actions">
                            {destinations
                              .filter((d) => d.city !== city)
                              .slice(0, 4)
                              .map((d) => (
                                <button key={d.city} type="button" className="d1-pill" onClick={() => update({ city: d.city })}>
                                  {d.city}
                                </button>
                              ))}
                          </div>
                        </>
                      )}
                    </InfoCard>
                  );
              }
            })}
          </div>
        )}
      </main>

      <UpNext
        items={items}
        current={current}
        ready={ready}
        loading={loading}
        city={city}
        search={search}
        nights={nights}
        onJump={(i) => go(i, true)}
      />

      {ready && items.length > 1 && (
        <div className="d1-nav">
          <button type="button" aria-label="Previous stay" disabled={current === 0} onClick={() => go(current - 1)}>
            <ChevronUp />
          </button>
          <button type="button" aria-label="Next stay" disabled={current >= items.length - 1} onClick={() => go(current + 1)}>
            <ChevronDown />
          </button>
        </div>
      )}
      <p className="d1-keys" aria-hidden="true">
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> next stay
        </span>
        <span>
          <kbd>←</kbd>
          <kbd>→</kbd> photos
        </span>
      </p>

      <BudgetSheet open={sheetOpen} onClose={closeSheet} search={search} nights={nights} update={update} />

      <div className="d1-toast-slot" role="status" aria-live="polite">
        {toast && <p className="d1-toast">{toast}</p>}
      </div>
    </div>
  );
}

/**
 * Deals first, led by the best-rated instant deal so the feed opens on a price falling to the budget, with a
 * hidden deal after every third; then the rest of the place at list price.
 */
function buildItems(allDeals: ShowcaseStay[], hidden: ShowcaseHidden[], browse: ShowcaseStay[]): FeedItem[] {
  const lead = allDeals.find((d) => d.instant);
  const deals = lead ? [lead, ...allDeals.filter((d) => d !== lead)] : allDeals;
  const items: FeedItem[] = [];
  let h = 0;
  const pushHidden = () => {
    items.push({ kind: "hidden", key: `h${h}`, deal: hidden[h] });
    h++;
  };
  deals.forEach((stay, i) => {
    items.push({ kind: "stay", key: `d${stay.id}`, stay, atBudget: true });
    if ((i + 1) % 3 === 0 && h < hidden.length) pushHidden();
  });
  while (h < hidden.length) pushHidden();

  const atBudget = items.length > 0;
  if (!atBudget) items.push({ kind: "empty", key: "empty" });

  const seen = new Set(deals.map((d) => d.id));
  const more = browse.filter((b) => !seen.has(b.id));
  if (atBudget && more.length > 0) items.push({ kind: "divider", key: "divider", count: more.length });
  more.forEach((stay) => items.push({ kind: "stay", key: `b${stay.id}`, stay, atBudget: false }));

  if (items.length > 1) items.push({ kind: "end", key: "end" });
  return items;
}

function StayCard({
  stay,
  atBudget,
  index,
  total,
  active,
  near,
  reduced,
  nights,
  guests,
  budget,
  saved,
  onSave,
  onShare,
}: {
  stay: ShowcaseStay;
  atBudget: boolean;
  index: number;
  total: number;
  active: boolean;
  near: boolean;
  reduced: boolean;
  nights: number;
  guests: number;
  budget: number;
  saved: boolean;
  onSave: () => void;
  onShare: () => void;
}) {
  const [shown, setShown] = useState(0);
  const count = stay.photos.length;
  const src = stay.photos[shown];
  const next = () => setShown((s) => (s + 1) % Math.max(1, count));
  const prev = () => setShown((s) => (s - 1 + Math.max(1, count)) % Math.max(1, count));
  const nameId = `d1-name-${index}`;

  // Left and right arrows flip through the photos of the stay in view.
  useEffect(() => {
    if (!active || count < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector(".d1-sheet[open]")) return;
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select")) return;
      if (e.key === "ArrowRight") setShown((s) => (s + 1) % count);
      else if (e.key === "ArrowLeft") setShown((s) => (s - 1 + count) % count);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, count]);

  const kind = stay.instant ? "instant" : atBudget ? "budget" : "list";
  const stars = stay.stars > 0 ? `${stay.stars}-star ${stay.typeLabel.toLowerCase()}` : stay.typeLabel;
  const go = stay.instant ? "Offer" : "Book";

  return (
    <article className="d1-item d1-stay" data-index={index} tabIndex={-1} aria-posinset={index + 1} aria-setsize={total} aria-labelledby={nameId}>
      <div className="d1-photo">
        {near && src && <img key={src} src={src} alt={`${stay.name}, photo ${shown + 1} of ${count}`} decoding="async" />}
      </div>
      <div className="d1-scrim" aria-hidden="true" />

      {count > 1 && (
        <div className="d1-flip">
          <button type="button" aria-label="Previous photo" onClick={prev}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <span aria-live="polite">
            <span className="d1-sr">Photo </span>
            {shown + 1}
            <span aria-hidden="true">/</span>
            <span className="d1-sr"> of </span>
            {count}
          </span>
          <button type="button" aria-label="Next photo" onClick={next}>
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="d1-caption">
        <StayPrice stay={stay} kind={kind} active={active} reduced={reduced} nights={nights} guests={guests} budget={budget} />
        <h2 id={nameId} className="d1-name">
          <Link className="d1-name-link" to={stay.href}>
            {stay.name}
          </Link>
        </h2>
        <p className="d1-meta">
          <MapPin aria-hidden="true" />
          {place(stay.area, stay.city)}
        </p>
        <p className="d1-meta">
          <span>{stars}</span>
          {stay.rating > 0 ? (
            <span className="d1-rating">
              <span className="d1-score">{stay.rating.toFixed(1)}</span>
              {stay.reviewCount > 0 ? `from ${plural(stay.reviewCount, "review")}` : "rating"}
            </span>
          ) : (
            <span>New, no reviews yet</span>
          )}
        </p>
        <p className="d1-meta">
          <BedDouble aria-hidden="true" />
          {stay.roomTypeName}, sleeps {stay.sleeps}
        </p>
      </div>

      <div className="d1-rail">
        <button type="button" className="d1-rail-btn d1-heart" aria-pressed={saved} onClick={onSave} aria-label={`Save ${stay.name}`}>
          <span className="d1-ico">
            <Heart aria-hidden="true" />
          </span>
          <span aria-hidden="true">{saved ? "Saved" : "Save"}</span>
        </button>
        <Link className="d1-go" data-kind={stay.instant ? "instant" : "list"} to={stay.href} aria-label={`${go} ${euros(stay.payTotal)}: ${stay.name}`}>
          <span>{go}</span>
          <b data-long={euros(stay.payTotal).length > 5 || undefined}>{euros(stay.payTotal)}</b>
        </Link>
        <button type="button" className="d1-rail-btn" onClick={onShare} aria-label={`Share ${stay.name}`}>
          <span className="d1-ico">
            <Share2 aria-hidden="true" />
          </span>
          <span aria-hidden="true">Share</span>
        </button>
        {count > 0 && (
          <button
            type="button"
            className="d1-rail-btn d1-photos"
            onClick={next}
            disabled={count < 2}
            aria-label={count < 2 ? "1 photo" : `Photo ${shown + 1} of ${count}. Show the next photo`}
          >
            <span className="d1-ico">
              <Images aria-hidden="true" />
            </span>
            <span aria-hidden="true">
              {shown + 1}/{count}
            </span>
          </button>
        )}
      </div>
    </article>
  );
}

/** The price, and for an instant deal the moment it falls from the list price to the guest's budget. */
function StayPrice({
  stay,
  kind,
  active,
  reduced,
  nights,
  guests,
  budget,
}: {
  stay: ShowcaseStay;
  kind: "instant" | "budget" | "list";
  active: boolean;
  reduced: boolean;
  nights: number;
  guests: number;
  budget: number;
}) {
  const instant = kind === "instant";
  const drop = usePriceDrop(stay.listTotal, stay.payTotal, instant && active, reduced || !instant);
  const shown = instant ? drop.value : stay.payTotal;
  const phase: Phase = instant ? drop.phase : "list";
  const stayFor = `${plural(nights, "night")}, ${plural(guests, "guest")}`;

  return (
    <div className="d1-price" data-kind={kind} data-phase={phase}>
      {kind !== "list" && (
        <p className="d1-tags">
          {instant ? (
            <span className="d1-tag d1-tag-instant">
              <BadgeCheck aria-hidden="true" /> Instant deal
            </span>
          ) : (
            <span className="d1-tag">At your budget</span>
          )}
          {stay.dealLabel && <span className="d1-tag">{stay.dealLabel}</span>}
        </p>
      )}
      <p className="d1-was" aria-hidden="true">
        {instant && phase !== "list" ? (
          <>
            <s className="d1-strike">{euros(stay.listTotal)}</s>
            <span className="d1-saving">You save {euros(stay.savings)}</span>
          </>
        ) : kind === "budget" ? (
          `List price, close to your ${euros(budget)}`
        ) : (
          "List price"
        )}
      </p>
      <p className="d1-now" aria-hidden="true" data-long={euros(stay.listTotal).length > 5 || undefined}>
        {euros(shown)}
      </p>
      <p className="d1-sr">
        {instant
          ? `List price ${euros(stay.listTotal)}. Your price ${euros(stay.payTotal)}, you save ${euros(stay.savings)}.`
          : `List price ${euros(stay.payTotal)}.`}
      </p>
      <p className="d1-note">{instant ? `Accepted by the owner for ${stayFor}` : `For ${stayFor}`}</p>
    </div>
  );
}

function HiddenCard({
  deal,
  index,
  total,
  nights,
  resultsHref,
}: {
  deal: ShowcaseHidden;
  index: number;
  total: number;
  nights: number;
  resultsHref: string;
}) {
  const titleId = `d1-hidden-${index}`;
  const offer = euros(deal.offerTotal);

  return (
    <article className="d1-item d1-hidden" data-index={index} tabIndex={-1} aria-posinset={index + 1} aria-setsize={total} aria-labelledby={titleId}>
      <div className="d1-veil">
        <EyeOff aria-hidden="true" />
        <p>Photos stay hidden until the owner accepts</p>
      </div>
      <div className="d1-caption">
        <div className="d1-price" data-kind="hidden">
          <p className="d1-tags">
            <span className="d1-tag d1-tag-hidden">
              <Lock aria-hidden="true" /> Hidden deal
            </span>
          </p>
          <h2 id={titleId} className="d1-name">
            {hiddenTitle(deal)}
          </h2>
          <p className="d1-was">may accept</p>
          <p className="d1-now" data-long={offer.length > 5 || undefined}>
            {offer}
          </p>
          <p className="d1-note">
            For {plural(nights, "night")}
            {deal.savePercentAtLeast > 0 && `, at least ${deal.savePercentAtLeast}% under its list price`}
          </p>
        </div>
        <p className="d1-meta">
          <BedDouble aria-hidden="true" />
          {deal.roomTypeName}
          {deal.rating > 0 && (
            <span className="d1-rating">
              <span className="d1-score">{deal.rating.toFixed(1)}</span> rating
            </span>
          )}
        </p>
        <p className="d1-fine">Send your offer from the full search. You see its name once the owner accepts.</p>
      </div>
      <div className="d1-rail">
        <Link className="d1-go" data-kind="hidden" to={resultsHref} aria-label={`Offer ${offer} from the full search`}>
          <span>Offer</span>
          <b data-long={offer.length > 5 || undefined}>{offer}</b>
        </Link>
      </div>
    </article>
  );
}

/**
 * Laptop only: the stays after the one in view, with a photo, name and price each, so a guest can jump ahead.
 * Hidden deals keep to their kind and place, with no photo. Not shown on phones, where the feed is the screen.
 */
function UpNext({
  items,
  current,
  ready,
  loading,
  city,
  search,
  nights,
  onJump,
}: {
  items: FeedItem[];
  current: number;
  ready: boolean;
  loading: boolean;
  city: string;
  search: ShowcaseSearch;
  nights: number;
  onJump: (i: number) => void;
}) {
  const isCard = (it: FeedItem) => it.kind === "stay" || it.kind === "hidden";
  const cardCount = ready ? items.filter(isCard).length : 0;
  const position = ready && items[current] && isCard(items[current]) ? items.slice(0, current + 1).filter(isCard).length : 0;

  const rows: { it: FeedItem; i: number }[] = [];
  if (ready) {
    let cards = 0;
    for (let i = current + 1; i < items.length && cards < UP_NEXT; i++) {
      const it = items[i];
      if (it.kind === "empty") continue;
      if (isCard(it)) cards++;
      rows.push({ it, i });
    }
  }
  const trip = `${day(search.checkIn)} to ${day(search.checkOut)}, ${plural(search.guests, "guest")}`;

  return (
    <aside className="d1-next" aria-labelledby="d1-next-title">
      <div className="d1-next-head">
        <h2 id="d1-next-title">Up next</h2>
        {position > 0 && (
          <p className="d1-next-count">
            {position} of {cardCount}
          </p>
        )}
      </div>
      <p className="d1-next-trip">{trip}</p>

      {loading ? (
        <p className="d1-next-quiet">{city ? `Finding stays in ${city}` : "Finding stays"}</p>
      ) : ready && rows.length === 0 ? (
        <p className="d1-next-quiet">{cardCount > 0 ? "That's the last one." : "Nothing more to show."}</p>
      ) : (
        <ol className="d1-next-list">
          {rows.map(({ it, i }) => {
            if (it.kind === "divider")
              return (
                <li key={it.key} className="d1-next-rule">
                  List prices from here
                </li>
              );
            if (it.kind === "end")
              return (
                <li key={it.key} className="d1-next-rule">
                  End of {city}
                </li>
              );
            if (it.kind === "hidden") {
              const offer = euros(it.deal.offerTotal);
              return (
                <li key={it.key}>
                  <button type="button" className="d1-next-row" data-kind="hidden" onClick={() => onJump(i)}>
                    <span className="d1-next-thumb d1-next-veil" aria-hidden="true">
                      <Lock />
                    </span>
                    <span className="d1-next-text">
                      <span className="d1-next-name">{hiddenTitle(it.deal)}</span>
                      <span className="d1-next-price">
                        <b>{offer}</b> may accept
                      </span>
                    </span>
                  </button>
                </li>
              );
            }
            if (it.kind !== "stay") return null;
            const stay = it.stay;
            const kind = stay.instant ? "instant" : "list";
            return (
              <li key={it.key}>
                <button type="button" className="d1-next-row" data-kind={kind} onClick={() => onJump(i)}>
                  <span className="d1-next-thumb">
                    {stay.photos[0] && <img src={photo(stay.photos[0], 240)} alt="" loading="lazy" decoding="async" />}
                  </span>
                  <span className="d1-next-text">
                    <span className="d1-next-name">{stay.name}</span>
                    <span className="d1-next-place">{place(stay.area, stay.city)}</span>
                    <span className="d1-next-price">
                      <b>{euros(stay.payTotal)}</b> {stay.instant ? "instant deal" : `for ${plural(nights, "night")}`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}

function InfoCard({ index, total, title, children }: { index: number; total: number; title: string; children: ReactNode }) {
  const id = `d1-info-${index}`;
  return (
    <article className="d1-item d1-info" data-index={index} tabIndex={-1} aria-posinset={index + 1} aria-setsize={total} aria-labelledby={id}>
      <h2 id={id} className="d1-statement">
        {title}
      </h2>
      {children}
    </article>
  );
}

function BudgetSheet({
  open,
  onClose,
  search,
  nights,
  update,
}: {
  open: boolean;
  onClose: () => void;
  search: ShowcaseSearch;
  nights: number;
  update: (patch: Partial<ShowcaseSearch>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [custom, setCustom] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setCustom("");
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open]);

  const choose = (budget: number) => {
    update({ budget });
    onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Math.round(Number(custom));
    if (Number.isFinite(n) && n >= 10) choose(n);
  };

  return (
    <dialog
      ref={ref}
      className="d1-sheet"
      aria-labelledby="d1-sheet-title"
      onClose={() => open && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="d1-sheet-body">
        <div className="d1-sheet-head">
          <h2 id="d1-sheet-title">Your budget</h2>
          <button type="button" className="d1-sheet-close" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        <p className="d1-sheet-sub">
          What you want to pay in total for {plural(nights, "night")}, {day(search.checkIn)} to {day(search.checkOut)}.
        </p>
        <div className="d1-choices">
          {budgetChoices(nights).map((b) => (
            <button key={b} type="button" className="d1-choice" aria-pressed={b === search.budget} onClick={() => choose(b)}>
              <b>{euros(b)}</b>
              <span>{euros(Math.round(b / Math.max(1, nights)))} a night</span>
            </button>
          ))}
        </div>
        <form className="d1-custom" onSubmit={submit}>
          <label htmlFor="d1-custom">Or type a total in euros</label>
          <div>
            <input
              id="d1-custom"
              type="number"
              inputMode="numeric"
              min={10}
              step={1}
              placeholder={String(search.budget)}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
            <button type="submit" className="d1-pill d1-pill-solid" disabled={!custom || Number(custom) < 10}>
              Set budget
            </button>
          </div>
        </form>
        <div className="d1-guests">
          <span id="d1-guests-label">Guests</span>
          <div role="group" aria-labelledby="d1-guests-label">
            <button type="button" aria-label="One guest fewer" disabled={search.guests <= 1} onClick={() => update({ guests: search.guests - 1 })}>
              <Minus aria-hidden="true" />
            </button>
            <output aria-live="polite">{search.guests}</output>
            <button type="button" aria-label="One more guest" disabled={search.guests >= 10} onClick={() => update({ guests: search.guests + 1 })}>
              <Plus aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Counts from the list price down to the guest's price while `active`, after a short pause. Resets when the
 * stay leaves the screen, so it plays again on the way back. With `still`, it shows the final price at once.
 */
function usePriceDrop(from: number, to: number, active: boolean, still: boolean) {
  const [state, setState] = useState<{ value: number; phase: Phase }>(() => (still ? { value: to, phase: "done" } : { value: from, phase: "list" }));

  useEffect(() => {
    if (still) {
      setState({ value: to, phase: "done" });
      return;
    }
    if (!active) {
      setState({ value: from, phase: "list" });
      return;
    }
    let raf = 0;
    const timer = window.setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / DROP_MS);
        const eased = 1 - Math.pow(1 - p, 3);
        setState({ value: Math.round(from - (from - to) * eased), phase: p < 1 ? "drop" : "done" });
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, DROP_DELAY);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [from, to, active, still]);

  return state;
}

function useReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Saved stays, kept in this browser only. */
function useSaved(): [number[], (id: number) => void] {
  const [ids, setIds] = useState<number[]>(() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]");
      return Array.isArray(raw) ? raw.filter((x): x is number => typeof x === "number") : [];
    } catch {
      return [];
    }
  });
  const toggle = (id: number) =>
    setIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        // Storage can be blocked; the heart still works for this visit.
      }
      return next;
    });
  return [ids, toggle];
}
