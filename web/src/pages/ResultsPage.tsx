import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { BadgeCheck, EyeOff, HandCoins, SearchX, SlidersHorizontal, Wallet, Zap } from "lucide-react";
import { BudgetSlider } from "../components/BudgetSlider";
import { activeFilterCount, FiltersPanel, type FilterPatch } from "../components/FiltersPanel";
import { ResultCard, SpecialDealCard } from "../components/ResultCards";
import { SearchPanel } from "../components/SearchPanel";
import { SendOfferDialog } from "../components/SendOfferDialog";
import { Steps } from "../components/Steps";
import { Empty, ErrorNote } from "../components/ui";
import { api, toQuery } from "../lib/api";
import { dateRange, money, nightsBetween, plural } from "../lib/format";
import { readSearch, searchQuery, type SearchState } from "../lib/search";
import type { Meta, PropertyCard, SearchResponse, SpecialDeal } from "../lib/types";
import { useAsync } from "../lib/useAsync";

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

/** Step 3: everything that fits the budget, instant deals, and hidden special deals. */
export default function ResultsPage() {
  const [params, setParams] = useSearchParams();
  const s = useMemo(() => readSearch(params), [params]);
  const nights = nightsBetween(s.checkIn, s.checkOut);
  const meta = useAsync(() => api.get<Meta>("/api/meta"), []);
  const result = useAsync(() => api.get<SearchResponse>("/api/search", searchQuery(s)), [params.toString()]);
  const [view, setView] = useState<View>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [offerFor, setOfferFor] = useState<SpecialDeal[] | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const update = (patch: Partial<SearchState>) => setParams(new URLSearchParams(toQuery(searchQuery({ ...s, ...patch })).slice(1)), { replace: true });

  const r = result.data;
  // New results: select every special deal by default.
  useEffect(() => {
    setSelected(new Set(r?.specialDeals.map((d) => d.token) ?? []));
  }, [r]);

  const bookable = useMemo(() => {
    if (!r) return [];
    const list = view === "within" ? r.withinBudget : view === "instant" ? r.instantDeals : [...r.withinBudget, ...r.instantDeals];
    return [...list].sort(sorters[s.sort] ?? sorters.recommended);
  }, [r, view, s.sort]);

  const chosen = r?.specialDeals.filter((d) => selected.has(d.token)) ?? [];
  const filters = activeFilterCount(s);

  return (
    <>
      <div className="results-top">
        <div className="container">
          <div className="row" style={{ marginBottom: 14 }}>
            <Steps current={3} />
          </div>
          <SearchPanel initial={s} compact />
        </div>
      </div>

      <div className="container">
        <div className="results-layout">
          <aside className={`results-aside${showFilters ? "" : " hide-sm"}`}>
            <div className="card">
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
                  {s.city || "Albania"}
                  {r && <span className="muted" style={{ fontWeight: 500 }}> · {plural(r.totalCount, "stay")} found</span>}
                </h1>
                <p className="muted" style={{ marginTop: 4 }}>
                  {dateRange(s.checkIn, s.checkOut)} · {plural(nights, "night")} · {plural(s.guests, "guest")}, {plural(s.rooms, "room")}
                  {s.budget !== null && <> · budget {money(s.budget)}</>}
                </p>
              </div>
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
                    <SummaryTile icon={<BadgeCheck />} tone="neutral" count={r.withinBudget.length} label="within your budget" pressed={view === "within"} onClick={() => setView(view === "within" ? "all" : "within")} />
                    <SummaryTile icon={<Zap />} tone="success" count={r.instantDeals.length} label="instant deals at your price" pressed={view === "instant"} onClick={() => setView(view === "instant" ? "all" : "instant")} />
                    <SummaryTile
                      icon={<EyeOff />}
                      tone="brand"
                      count={r.specialDeals.length}
                      label="hidden special deals"
                      onClick={() => document.getElementById("special-deals")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    />
                  </div>
                )}

                {s.budget === null && <UnlockDeals onSet={(budget) => update({ budget })} nights={nights} />}

                {bookable.length > 0 ? (
                  bookable.map((p) => <ResultCard key={p.id} p={p} search={s} nights={nights} />)
                ) : r.totalCount === 0 ? (
                  <Empty icon={<SearchX />} title="Nothing matches yet">
                    Try a higher budget, other dates or fewer filters. Owners often accept more than you'd expect, so a small raise can unlock special deals.
                  </Empty>
                ) : view !== "all" ? (
                  <Empty icon={<SearchX />} title="None in this group" action={<button className="btn" onClick={() => setView("all")}>Show all</button>} />
                ) : (
                  <div className="alert alert-brand">
                    <EyeOff />
                    Nothing is bookable straight away at this budget, but owners below may accept your offer.
                  </div>
                )}

                {r.specialDeals.length > 0 && (
                  <section className="special-section" id="special-deals">
                    <div className="special-head">
                      <div className="spacer">
                        <span className="eyebrow">Special deals</span>
                        <h2 style={{ marginTop: 6 }}>
                          {plural(r.specialDeals.length, "owner")} may accept {money(r.budget ?? 0)}
                        </h2>
                        <p>
                          These stays are listed above your budget and stay anonymous for now. Send your offer to one or all of them. The
                          first owner to accept gets the booking, and only then do you see which property it is.
                        </p>
                      </div>
                    </div>
                    {r.specialDeals.map((d) => (
                      <SpecialDealCard
                        key={d.token}
                        d={d}
                        nights={nights}
                        guests={s.guests}
                        selected={selected.has(d.token)}
                        onToggle={() =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(d.token)) next.delete(d.token);
                            else next.add(d.token);
                            return next;
                          })
                        }
                        onSend={() => setOfferFor([d])}
                      />
                    ))}
                    <div className="offer-bar">
                      <HandCoins size={22} color="var(--brand-120)" />
                      <div className="spacer">
                        <b>
                          Send {money(r.budget ?? 0)} to {plural(chosen.length, "owner")}
                        </b>
                        <p>One offer, many chances. Nothing to pay now.</p>
                      </div>
                      <button className="btn btn-primary btn-lg" disabled={chosen.length === 0} onClick={() => setOfferFor(chosen)}>
                        Send offer{chosen.length > 1 ? "s" : ""}
                      </button>
                    </div>
                  </section>
                )}
              </div>
            ) : null}
          </section>
        </div>
      </div>

      {offerFor && <SendOfferDialog deals={offerFor} checkIn={s.checkIn} checkOut={s.checkOut} guests={s.guests} rooms={s.rooms} onClose={() => setOfferFor(null)} />}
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
