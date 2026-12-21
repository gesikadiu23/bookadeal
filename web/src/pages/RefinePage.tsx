import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowRight, Pencil } from "lucide-react";
import { BudgetSlider } from "../components/BudgetSlider";
import { activeFilterCount, FiltersPanel } from "../components/FiltersPanel";
import { Steps } from "../components/Steps";
import { api, toQuery } from "../lib/api";
import { dateRange, nightsBetween, plural } from "../lib/format";
import { destinationImage, heroImages } from "../lib/images";
import { readSearch, searchQuery, type SearchState } from "../lib/search";
import type { Meta, SearchResponse } from "../lib/types";
import { useAsync } from "../lib/useAsync";

/** Step 2: optional second round of filters. Can be skipped. */
export default function RefinePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const fromUrl = useMemo(() => readSearch(params), [params]);
  const [s, setS] = useState<SearchState>(fromUrl);
  const meta = useAsync(() => api.get<Meta>("/api/meta"), []);
  const nights = nightsBetween(s.checkIn, s.checkOut);

  // Live count of what the current filters would show.
  const [preview, setPreview] = useState<SearchResponse>();
  useEffect(() => {
    const t = setTimeout(() => {
      api
        .get<SearchResponse>("/api/search", searchQuery(s))
        .then(setPreview)
        .catch(() => setPreview(undefined));
    }, 250);
    return () => clearTimeout(t);
  }, [s]);

  const go = (state: SearchState) => navigate(`/search${toQuery(searchQuery(state))}`);
  const skip = () => go({ ...fromUrl, tags: [], stars: [], types: [], facilities: [], maxDistanceKm: null, budget: s.budget });
  const filters = activeFilterCount(s);

  return (
    <div className="container" style={{ paddingTop: 28 }}>
      <Steps current={2} />
      <div className="row" style={{ marginTop: 20, alignItems: "flex-end" }}>
        <div className="spacer">
          <h1>Fine-tune your search</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Optional. Pick what matters, or skip straight to every stay at your budget.
          </p>
        </div>
      </div>

      <div className="refine">
        <aside className="card trip-card">
          <div className="trip-card-image">
            <img src={destinationImage(s.city) ?? heroImages.main} alt="" />
            <h3>{s.city || "Anywhere in Albania"}</h3>
          </div>
          <dl className="trip-facts" style={{ margin: 0 }}>
            <div>
              <dt>Dates</dt>
              <dd>{dateRange(s.checkIn, s.checkOut)}</dd>
            </div>
            <div>
              <dt>Length</dt>
              <dd>{plural(nights, "night")}</dd>
            </div>
            <div>
              <dt>Guests</dt>
              <dd>{plural(s.guests, "guest")}</dd>
            </div>
            <div>
              <dt>Rooms</dt>
              <dd>{plural(s.rooms, "room")}</dd>
            </div>
          </dl>
          <div className="budget-box">
            <div className="label" style={{ marginBottom: 6 }}>
              What's your budget for the stay?
            </div>
            <BudgetSlider value={s.budget} max={Math.max(preview?.maxListTotal ?? 0, s.budget ?? 0, 600)} nights={nights} onCommit={(budget) => setS((p) => ({ ...p, budget }))} />
          </div>
          <div style={{ padding: "0 20px 18px" }}>
            <Link to="/" className="btn btn-subtle btn-sm" style={{ paddingLeft: 0 }}>
              <Pencil /> Change destination or dates
            </Link>
          </div>
        </aside>

        <section className="card" style={{ overflow: "visible" }}>
          <div className="card-header">
            <h3 className="spacer">Refine your search</h3>
            {filters > 0 && (
              <button
                className="btn btn-subtle btn-sm"
                onClick={() => setS((p) => ({ ...p, tags: [], stars: [], types: [], facilities: [], maxDistanceKm: null }))}
              >
                Clear {plural(filters, "filter")}
              </button>
            )}
          </div>
          <FiltersPanel value={s} meta={meta.data} columns onChange={(patch) => setS((p) => ({ ...p, ...patch }))} />
          <div className="refine-actions">
            <span className="muted small spacer" style={{ alignSelf: "center" }}>
              {preview ? <PreviewText r={preview} /> : "Counting stays…"}
            </span>
            <button className="btn btn-lg" onClick={skip}>
              Skip
            </button>
            <button className="btn btn-primary btn-lg btn-glow" onClick={() => go(s)}>
              Show {preview ? plural(preview.totalCount, "stay") : "stays"} <ArrowRight />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function PreviewText({ r }: { r: SearchResponse }) {
  const deals = r.instantDeals.length + r.specialDeals.length;
  if (r.totalCount === 0) return <>No stays match. Try fewer filters or another budget.</>;
  return (
    <>
      <b className="strong" style={{ color: "var(--ink)" }}>
        {plural(r.withinBudget.length, "stay")}
      </b>{" "}
      {r.budget !== null ? "close to your budget" : "to book"}
      {r.budget !== null && (
        <>
          {" "}
          ·{" "}
          <b className="strong" style={{ color: "var(--success)" }}>
            {plural(deals, "deal")}
          </b>{" "}
          below list price
        </>
      )}
    </>
  );
}
