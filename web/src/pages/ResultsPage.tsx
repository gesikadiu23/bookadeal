import { lazy, Suspense, useCallback, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { BadgeCheck, EyeOff, Map as MapIcon, SearchX, SlidersHorizontal, Wallet, X, Zap } from "lucide-react";
import { BudgetSlider } from "../components/BudgetSlider";
import { activeFilterCount, FiltersPanel, type FilterPatch } from "../components/FiltersPanel";
import { LiveSpecialDeals } from "../components/LiveSpecialDeals";
import { ResultCard } from "../components/ResultCards";
import { SearchPanel } from "../components/SearchPanel";
import { Steps } from "../components/Steps";
import { Empty, ErrorNote } from "../components/ui";
import { api, toQuery } from "../lib/api";
import { dateRange, money, nightsBetween, plural } from "../lib/format";
import { readSearch, searchQuery, type SearchState } from "../lib/search";
import { takePrefetchedSearch } from "../lib/searchCache";
import type { Meta, PropertyCard, SearchResponse } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import type { LatLngTuple } from "../lib/map";

// Leaflet is only downloaded when a results page shows a map.
const MapPreview = lazy(() => import("../components/maps/ResultsMap").then((m) => ({ default: m.MapPreview })));
const ResultsMap = lazy(() => import("../components/maps/ResultsMap").then((m) => ({ default: m.ResultsMap })));

type View = "all" | "within" | "instant";

const sorters: Record<string, (a: PropertyCard, b: PropertyCard) => number> = {
  price: (a, b) => a.payTotal - b.payTotal,
  rating: (a, b) => b.rating - a.rating,
  distance: (a, b) => a.distanceKm - b.distanceKm,
  savings: (a, b) => b.savings - a.savings,
  recommended: (a, b) => score(b) - score(a),
};
function score(p: PropertyCard) {
  return p.rating * 10 + (p.listTotal > 0 ? (p.savings / p.listTotal) * 20 : 0);
}

/** Step 3: stays within 5% of the budget, instant deals, and hidden special deals. Cheaper stays aren't shown. */
export default function ResultsPage() {
  const [params, setParams] = useSearchParams();
  const s = useMemo(() => readSearch(params), [params]);
  const nights = nightsBetween(s.checkIn, s.checkOut);
  const meta = useAsync(() => api.get<Meta>("/api/meta"), []);
  // Arriving from the "finding stays" screen, the search is already running (or done): use it.
  const result = useAsync(() => takePrefetchedSearch(s) ?? api.get<SearchResponse>("/api/search", searchQuery(s)), [params.toString()]);
  const [view, setView] = useState<View>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const closeMap = useCallback(() => setShowMap(false), []);

  const update = (patch: Partial<SearchState>) => setParams(new URLSearchParams(toQuery(searchQuery({ ...s, ...patch })).slice(1)), { replace: true });

  const r = result.data;
  const bookable = useMemo(() => {
    if (!r) return [];
    const list = view === "within" ? r.withinBudget : view === "instant" ? r.instantDeals : [...r.withinBudget, ...r.instantDeals];
    return [...list].sort(sorters[s.sort] ?? sorters.recommended);
  }, [r, view, s.sort]);

  const filters = activeFilterCount(s);
  // Memoised: a new empty array on every render would make the map re-fit and forget "Search this area".
  const deals = useMemo(() => (r && r.budget !== null ? r.specialDeals : []), [r]);
  const place = s.bbox ? "The map area" : s.city || "Albania";

  const cityCenter = useMemo<LatLngTuple | null>(() => {
    const c = meta.data?.cityCenters.find((x) => x.city.toLowerCase() === s.city.trim().toLowerCase());
    return c ? [c.latitude, c.longitude] : null;
  }, [meta.data, s.city]);

  const showHiddenDeals = () => {
    setShowMap(false);
    requestAnimationFrame(() => document.getElementById("special-deals")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <>
      <div className="results-top">
        <div className="container">
          <div className="row" style={{ marginBottom: 14 }}>
            <Steps current={2} />
          </div>
          <SearchPanel initial={s} compact />
        </div>
      </div>

      <div className="container">
        <div className="results-layout">
          <aside className={`results-aside${showFilters ? "" : " hide-sm"}`}>
            <div className="card map-preview-card hide-sm">
              <Suspense fallback={<div className="map-preview skeleton" />}>
                <MapPreview cards={bookable} deals={deals} cityCenter={cityCenter} bbox={s.bbox} onOpen={() => setShowMap(true)} />
              </Suspense>
            </div>
            <div className="card" style={{ marginTop: 14 }}>
              <div className="card-header">
                <Wallet size={18} color="var(--brand)" />
                <h3 className="spacer">Your budget</h3>
              </div>
              <div className="card-body">
                <BudgetSlider value={s.budget} max={Math.max(r?.maxListTotal ?? 0, s.budget ?? 0, 600)} nights={nights} onCommit={(budget) => update({ budget })} />
              </div>
            </div>
            <div className="card" style={{ marginTop: 14 }}>
              <div className="card-header">
                <SlidersHorizontal size={18} color="var(--brand)" />
                <h3 className="spacer">Filters</h3>
                {filters > 0 && (
                  <button className="btn btn-subtle btn-sm" onClick={() => update({ tags: [], stars: [], types: [], facilities: [], maxDistanceKm: null })}>
                    Clear all
                  </button>
                )}
              </div>
              <FiltersPanel value={s} meta={meta.data} facilityLimit={6} onChange={(patch: FilterPatch) => update(patch)} />
            </div>
          </aside>

          <section>
            <div className="results-head">
              <div className="spacer">
                <h1>
                  {place}
                  {r && <span className="muted" style={{ fontWeight: 500 }}> · {plural(r.totalCount, "stay")} found</span>}
                </h1>
                <p className="muted" style={{ marginTop: 4 }}>
                  {dateRange(s.checkIn, s.checkOut)} · {plural(nights, "night")} · {plural(s.guests, "guest")}, {plural(s.rooms, "room")}
                  {s.budget !== null && <> · budget {money(s.budget)}</>}
                </p>
                {s.bbox && (
                  <button className="btn btn-sm btn-subtle" style={{ marginTop: 6, paddingLeft: 0 }} onClick={() => update({ bbox: null })}>
                    <X /> Clear the map area
                  </button>
                )}
              </div>
              <button className="btn btn-sm show-sm" onClick={() => setShowMap(true)}>
                <MapIcon /> Map
              </button>
              <button className="btn btn-sm show-sm" onClick={() => setShowFilters((f) => !f)}>
                <SlidersHorizontal /> Filters{filters > 0 && ` (${filters})`}
              </button>
              <label className="sr-only" htmlFor="sort">
                Sort by
              </label>
              <select id="sort" className="select" value={s.sort} onChange={(e) => update({ sort: e.target.value })}>
                <option value="recommended">Sort: Recommended</option>
                <option value="price">Price (lowest first)</option>
                <option value="savings">Biggest savings</option>
                <option value="rating">Guest rating</option>
                <option value="distance">Distance from centre</option>
              </select>
            </div>

            {result.error && <ErrorNote message={result.error} onRetry={result.reload} />}

            {result.loading && !r ? (
              <ResultSkeletons />
            ) : r ? (
              <div style={{ opacity: result.loading ? 0.55 : 1, transition: "opacity .2s" }}>
                {s.budget !== null && (
                  <div className="summary-strip">
                    <SummaryTile icon={<BadgeCheck />} tone="neutral" count={r.withinBudget.length} label={r.withinBudget.length === 1 ? "stay close to your budget" : "stays close to your budget"} pressed={view === "within"} onClick={() => setView(view === "within" ? "all" : "within")} />
                    <SummaryTile icon={<Zap />} tone="success" count={r.instantDeals.length} label={r.instantDeals.length === 1 ? "instant deal at your price" : "instant deals at your price"} pressed={view === "instant"} onClick={() => setView(view === "instant" ? "all" : "instant")} />
                    <SummaryTile
                      icon={<EyeOff />}
                      tone="brand"
                      count={r.specialDeals.length}
                      label={r.specialDeals.length === 1 ? "hidden special deal" : "hidden special deals"}
                      onClick={() => document.getElementById("special-deals")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    />
                  </div>
                )}

                {s.budget === null && <UnlockDeals onSet={(budget) => update({ budget })} nights={nights} />}

                {bookable.length > 0 ? (
                  bookable.map((p) => <ResultCard key={p.id} p={p} search={s} nights={nights} />)
                ) : r.totalCount === 0 ? (
                  <Empty icon={<SearchX />} title={s.budget !== null ? `Nothing near ${money(s.budget)} yet` : "Nothing matches yet"}>
                    {s.budget !== null
                      ? `We show stays within 5% of your budget (${money(s.budget * 0.95)} to ${money(s.budget * 1.05)}), plus deals on pricier ones. Try another amount, other dates or fewer filters.`
                      : "Try other dates or fewer filters."}
                  </Empty>
                ) : view !== "all" ? (
                  <Empty icon={<SearchX />} title="None in this group" action={<button className="btn" onClick={() => setView("all")}>Show all</button>} />
                ) : (
                  <div className="alert alert-brand">
                    <EyeOff />
                    Nothing is bookable straight away at this budget, but owners below may accept your offer.
                  </div>
                )}

                {r.specialDeals.length > 0 && r.budget !== null && (
                  <LiveSpecialDeals deals={r.specialDeals} search={s} budget={r.budget} nights={nights} meta={meta.data} />
                )}
              </div>
            ) : null}
          </section>
        </div>
      </div>

      {showMap && r && (
        <Suspense fallback={null}>
          <ResultsMap
            title={place}
            cards={bookable}
            deals={deals}
            search={s}
            nights={nights}
            budget={r.budget}
            cityCenter={cityCenter}
            loading={result.loading}
            onSearchArea={(bbox) => update({ bbox, city: "" })}
            onShowHiddenDeals={showHiddenDeals}
            onClose={closeMap}
          />
        </Suspense>
      )}
    </>
  );
}

function SummaryTile({
  icon,
  tone,
  count,
  label,
  pressed,
  onClick,
}: {
  icon: ReactNode;
  tone: "neutral" | "success" | "brand";
  count: number;
  label: string;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button className="summary-tile" aria-pressed={pressed} onClick={onClick}>
      <span className={`tier-icon tone-${tone}`}>{icon}</span>
      <span>
        <b>{count}</b>
        <span>{label}</span>
      </span>
    </button>
  );
}

function UnlockDeals({ onSet, nights }: { onSet: (budget: number) => void; nights: number }) {
  const [value, setValue] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(value);
    if (n > 0) onSet(n);
  };
  return (
    <form className="unlock" onSubmit={submit} style={{ marginBottom: 18, marginTop: 0 }}>
      <span className="tier-icon tone-brand">
        <Zap />
      </span>
      <div className="spacer">
        <h4>Add a budget to unlock deals</h4>
        <p className="muted small">
          We'll show places that drop to your price instantly, and hidden ones that may accept an offer. For {plural(nights, "night")}, in total.
        </p>
      </div>
      <div className="input-affix" style={{ width: 130 }}>
        <span>€</span>
        <input className="input" inputMode="numeric" placeholder="300" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))} aria-label="Budget" />
      </div>
      <button className="btn btn-primary" type="submit">
        Show deals
      </button>
    </form>
  );
}

function ResultSkeletons() {
  return (
    <div className="stack" style={{ gap: 14 }}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton" style={{ height: 210, borderRadius: 16 }} />
      ))}
    </div>
  );
}
