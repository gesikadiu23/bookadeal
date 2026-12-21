import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowRight, Check, Search } from "lucide-react";
import { api, toQuery } from "../lib/api";
import { dateRange, money, plural } from "../lib/format";
import { destinationImage, heroImages } from "../lib/images";
import { readSearch, searchQuery } from "../lib/search";
import { prefetchSearch } from "../lib/searchCache";
import type { Destination, SearchResponse } from "../lib/types";

/** How long the screen shows, even when the search answers sooner. */
const DURATION = 3000;
/** When each line of the checklist starts. The last one finishes at DURATION. */
const STEP_AT = [0, 750, 1500, 2250];
/** If the search is slow, go to the results page anyway after this; it keeps loading there. */
const MAX_WAIT = 10000;

/** Stays lighting up on the radar: fixed spots inside the circle, appearing one after another. Every fifth is a deal. */
const DOTS = Array.from({ length: 18 }, (_, i) => {
  const angle = i * 2.39996; // golden angle: spread evenly without a pattern
  const r = 16 + ((i * 37) % 30);
  return { x: 50 + r * Math.cos(angle), y: 50 + r * Math.sin(angle), delay: 150 + i * 150, deal: i % 5 === 3 };
});

/**
 * Between the home page and the results: three seconds of "the engine at work" while the real search runs,
 * so the results are ready the moment it ends. The numbers on it are real: stays in the place, matches found.
 */
export default function SearchingPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const s = useMemo(() => readSearch(params), [params]);
  const resultsUrl = `/search${toQuery(searchQuery(s))}`;

  const [elapsed, setElapsed] = useState(0);
  const [found, setFound] = useState<SearchResponse>();
  const [settled, setSettled] = useState(false);
  const [inPlace, setInPlace] = useState<number>();
  const left = useRef(false);

  // The real search starts straight away; the results page picks it up.
  useEffect(() => {
    let live = true;
    prefetchSearch(s)
      .then((r) => live && setFound(r))
      .catch(() => {})
      .finally(() => live && setSettled(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString()]);

  // How many stays there are to look through, for the counter.
  useEffect(() => {
    api
      .get<Destination[]>("/api/destinations")
      .then((list) => {
        const place = s.city ? list.find((d) => d.city.toLowerCase() === s.city.trim().toLowerCase()) : undefined;
        setInPlace(place ? place.propertyCount : s.city ? undefined : list.reduce((n, d) => n + d.propertyCount, 0));
      })
      .catch(() => {});
  }, [s.city]);

  // The clock behind every animation and counter.
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      setElapsed(now - start);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  // On to the results once the three seconds are up and the search has answered (or it's taking too long).
  useEffect(() => {
    if (left.current) return;
    if ((elapsed >= DURATION && settled) || elapsed >= MAX_WAIT) {
      left.current = true;
      navigate(resultsUrl, { replace: true });
    }
  }, [elapsed, settled, navigate, resultsUrl]);

  const place = s.city || "Albania";
  const progress = Math.min(1, elapsed / DURATION);
  const scanned = inPlace ? Math.round(inPlace * Math.min(1, elapsed / (STEP_AT[1] + 400))) : undefined;
  const matches = found ? Math.round(found.totalCount * Math.min(1, Math.max(0, (elapsed - STEP_AT[1]) / (DURATION - STEP_AT[1])))) : undefined;

  const steps = [
    inPlace ? `Scanning ${scanned} of ${plural(inPlace, "stay")} in ${place}` : `Scanning stays in ${place}`,
    `Comparing nightly prices for ${dateRange(s.checkIn, s.checkOut)}`,
    s.budget !== null ? `Checking which owners accept ${money(s.budget)} straight away` : `Checking what's free for ${plural(s.guests, "guest")}`,
    s.budget !== null ? "Looking for hidden deals at your price" : "Ranking stays by value",
  ];
  const stateOf = (i: number) => {
    const end = i + 1 < STEP_AT.length ? STEP_AT[i + 1] : DURATION;
    if (elapsed >= end && (i + 1 < STEP_AT.length || settled)) return "done";
    return elapsed >= STEP_AT[i] ? "active" : "waiting";
  };
  const active = steps.find((_, i) => stateOf(i) === "active");

  return (
    <section className="engine">
      <div className="engine-bg" style={{ backgroundImage: `url(${destinationImage(s.city) ?? heroImages.main})` }} aria-hidden />
      <div className="engine-card">
        <div className="engine-radar" aria-hidden>
          <div className="engine-sweep" />
          {DOTS.map((d, i) => (
            <span
              key={i}
              className={`engine-dot${d.deal ? " is-deal" : ""}${elapsed >= d.delay ? " is-on" : ""}`}
              style={{ left: `${d.x}%`, top: `${d.y}%` }}
            />
          ))}
          <div className="engine-core">
            <Search />
          </div>
        </div>

        <h1>Finding the best stays at the best prices</h1>
        <p className="engine-trip">
          {place} · {dateRange(s.checkIn, s.checkOut)} · {plural(s.guests, "guest")}
          {s.budget !== null && <> · budget {money(s.budget)}</>}
        </p>

        <ol className="engine-steps">
          {steps.map((text, i) => {
            const state = stateOf(i);
            return (
              <li key={i} className={`is-${state}`}>
                <span className="engine-step-icon">{state === "done" ? <Check /> : state === "active" ? <span className="engine-spin" /> : null}</span>
                {text}
              </li>
            );
          })}
        </ol>

        <div className="engine-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Searching">
          <span style={{ width: `${progress * 100}%` }} />
        </div>
        <p className="engine-found" aria-live="polite">
          {matches ? `${plural(matches, "match", "matches")} so far` : " "}
        </p>
        <p className="sr-only" role="status">
          {active ?? "Search finished. Opening your results."}
        </p>

        <Link to={resultsUrl} replace className="engine-skip">
          Show results now <ArrowRight />
        </Link>
      </div>
    </section>
  );
}
