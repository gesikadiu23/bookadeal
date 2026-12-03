import { Link } from "react-router";
import { ArrowRight, Check, Lock, MapPin, Sparkles, TrendingDown, Zap } from "lucide-react";
import { toQuery } from "../lib/api";
import { money, plural, propertyTypeLabel } from "../lib/format";
import { anonymousImage, sized } from "../lib/images";
import { searchQuery, type SearchState } from "../lib/search";
import type { PropertyCard, SpecialDeal } from "../lib/types";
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

/** A hidden special deal: what kind of place and where, but not which one. */
export function SpecialDealCard({
  d,
  nights,
  guests,
  selected,
  onToggle,
  onSend,
}: {
  d: SpecialDeal;
  nights: number;
  guests: number;
  selected: boolean;
  onToggle: () => void;
  onSend: () => void;
}) {
  return (
    <article className={`special${selected ? "" : " unselected"}`}>
      <div className="special-media">
        <img src={anonymousImage(d.type)} alt="" loading="lazy" />
        <div className="lock">
          <Lock />
          Name and photos revealed
          <br />
          when the owner accepts
        </div>
      </div>
      <div className="special-body">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="spacer">
            <div className="result-title">
              <h3>
                {d.stars > 0 ? `${d.stars}-star ` : ""}
                {propertyTypeLabel[d.type].toLowerCase()} in {d.area}
              </h3>
              <Stars count={d.stars} />
            </div>
            <div className="result-loc">
              <MapPin /> {d.area}, {d.city} · {d.distanceKm} km from centre
            </div>
          </div>
          <Rating score={d.rating} reviews={d.reviewCount} />
        </div>
        <div className="row small muted" style={{ gap: 6 }}>
          <span className="redacted" style={{ width: 120 }} aria-label="Hidden name" />
          <span className="redacted" style={{ width: 64 }} aria-hidden />
        </div>
        <div className="result-chips">
          {d.facilities.slice(0, 5).map((f) => (
            <span key={f} className="chip">
              <FacilityIcon name={f} /> {f}
            </span>
          ))}
        </div>
      </div>
      <div className="special-price">
        <label className="check" style={{ padding: 0 }}>
          <input type="checkbox" checked={selected} onChange={onToggle} />
          Include in my offer
        </label>
        <div>
          {d.savePercentAtLeast > 0 && (
            <span className="badge badge-brand">
              <Sparkles /> {d.savePercentAtLeast}%+ below list
            </span>
          )}
          <div className="price-now" style={{ marginTop: 6 }}>
            {money(d.offerTotal)}
          </div>
          <div className="price-for">
            your offer · {plural(nights, "night")}, {plural(guests, "guest")}
          </div>
        </div>
        <button className="btn btn-tint" onClick={onSend}>
          Offer this one only
        </button>
      </div>
    </article>
  );
}
