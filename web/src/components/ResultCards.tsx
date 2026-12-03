import { Link } from "react-router";
import { ArrowRight, Check, MapPin, TrendingDown, Zap } from "lucide-react";
import { toQuery } from "../lib/api";
import { money, plural, propertyTypeLabel } from "../lib/format";
import { sized } from "../lib/images";
import { searchQuery, type SearchState } from "../lib/search";
import type { PropertyCard } from "../lib/types";
import { FacilityIcon } from "./icons";
import { Rating, Stars } from "./ui";

export function propertyLink(id: number, s: Pick<SearchState, "checkIn" | "checkOut" | "rooms" | "guests" | "budget">) {
  return `/property/${id}${toQuery(searchQuery({ checkIn: s.checkIn, checkOut: s.checkOut, rooms: s.rooms, guests: s.guests, budget: s.budget }))}`;
}

/** A bookable result: within budget (list price) or an instant deal (the guest's budget, pre-approved). */
export function ResultCard({ p, search, nights }: { p: PropertyCard; search: SearchState; nights: number }) {
  const instant = p.kind === "Instant";
  const href = propertyLink(p.id, search);
  return (
    <article className={`result${instant ? " is-instant" : ""}`}>
      <Link to={href} className="result-media" aria-label={p.name}>
        <img src={sized(p.photos[0], 600)} alt="" loading="lazy" />
        {instant ? (
          <span className="badge badge-success">
            <Zap /> Instant deal
          </span>
        ) : p.dealLabel ? (
          <span className="badge badge-brand">{p.dealLabel}</span>
        ) : null}
      </Link>
      <div className="result-body">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="spacer" style={{ minWidth: 0 }}>
            <div className="result-title">
              <h3>
                <Link to={href}>{p.name}</Link>
              </h3>
              <Stars count={p.stars} />
            </div>
            <div className="result-loc">
              <MapPin /> {p.area}, {p.city} · {p.distanceKm} km from centre
            </div>
          </div>
          <Rating score={p.rating} reviews={p.reviewCount} />
        </div>
        <div className="row small" style={{ gap: 8 }}>
          <span className="badge badge-neutral">{propertyTypeLabel[p.type]}</span>
          {p.bedrooms > 1 && <span className="muted">{plural(p.bedrooms, "bedroom")}</span>}
          <span className="muted">Sleeps {p.maxGuestsPerUnit}</span>
        </div>
        <p className="result-summary">{p.summary}</p>
        <div className="result-chips">
          {p.facilities.slice(0, 4).map((f) => (
            <span key={f} className="chip">
              <FacilityIcon name={f} /> {f}
            </span>
          ))}
        </div>
      </div>
      <div className="result-price">
        <div>
          {instant ? (
            <span className="save-pill">
              <TrendingDown /> {money(p.savings)} off
            </span>
          ) : (
            <span className="small muted">
              <Check size={13} style={{ verticalAlign: -2 }} /> Fits your budget
            </span>
          )}
        </div>
        <div>
          {instant && <div className="price-was">{money(p.listTotal)}</div>}
          <div className="price-now">{money(p.payTotal)}</div>
          <div className="price-for">
            {plural(nights, "night")}, {plural(search.guests, "guest")}
          </div>
          {instant && <div className="small" style={{ color: "var(--success)", fontWeight: 600, marginTop: 4 }}>Confirmed instantly</div>}
        </div>
        <Link to={href} className={`btn ${instant ? "btn-success" : "btn-primary"}`}>
          See stay <ArrowRight />
        </Link>
      </div>
    </article>
  );
}
