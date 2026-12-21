import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import L from "leaflet";
import { ArrowRight, EyeOff, Map as MapIcon, MapPin, Search, X, Zap } from "lucide-react";
import { money, plural, propertyTypeLabel } from "../../lib/format";
import { sized } from "../../lib/images";
import { ALBANIA, applyView, bboxOf, labelIcon, onUserMove, parseBbox, quietly, useLeafletMap, type InitialView, type LatLngTuple } from "../../lib/map";
import type { SearchState } from "../../lib/search";
import type { PropertyCard, SpecialDeal } from "../../lib/types";
import { propertyLink } from "../ResultCards";
import { Rating, Stars } from "../ui";

/** One thing on the map: a bookable stay, or the hidden deals in one approximate area. */
type Spot =
  | { kind: "card"; key: string; at: LatLngTuple; card: PropertyCard }
  | { kind: "hidden"; key: string; at: LatLngTuple; deals: SpecialDeal[] };

function toSpots(cards: PropertyCard[], deals: SpecialDeal[]): Spot[] {
  const spots: Spot[] = [];
  for (const c of cards)
    if (c.latitude !== null && c.longitude !== null) spots.push({ kind: "card", key: `c${c.id}`, at: [c.latitude, c.longitude], card: c });
  // Hidden deals only come with a rounded position, so deals in the same square share one marker.
  const groups = new Map<string, SpecialDeal[]>();
  for (const d of deals) {
    if (d.approxLatitude === null || d.approxLongitude === null) continue;
    const k = `${d.approxLatitude},${d.approxLongitude}`;
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  for (const [k, list] of groups) spots.push({ kind: "hidden", key: `h${k}`, at: [list[0].approxLatitude!, list[0].approxLongitude!], deals: list });
  return spots;
}

function spotLabel(s: Spot) {
  if (s.kind === "card") return money(s.card.payTotal);
  return s.deals.length === 1 ? "Hidden deal" : `${s.deals.length} hidden deals`;
}
const spotTone = (s: Spot) => (s.kind === "hidden" ? "hidden" : s.card.kind === "Instant" ? "instant" : "standard");

/** Fit everything in view; with nothing to show, the city (or the whole country). */
function viewFor(spots: Spot[], cityCenter: LatLngTuple | null): InitialView {
  if (spots.length > 0) return { bounds: L.latLngBounds(spots.map((s) => s.at)), maxZoom: 15 };
  if (cityCenter) return { center: cityCenter, zoom: 13 };
  return { bounds: ALBANIA };
}

/** Approximate areas of hidden deals: about the size of the rounding, so the circle never points at a building. */
const HIDDEN_RADIUS_M = 700;

// ---------- Small map beside the results ----------

/** A still map of the results. Clicking it opens the full map. */
export function MapPreview({
  cards,
  deals,
  cityCenter,
  bbox,
  onOpen,
}: {
  cards: PropertyCard[];
  deals: SpecialDeal[];
  cityCenter: LatLngTuple | null;
  bbox: string | null;
  onOpen: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const spots = useMemo(() => toSpots(cards, deals), [cards, deals]);
  const box = parseBbox(bbox);
  const map = useLeafletMap(el, () => (box ? { bounds: box } : viewFor(spots, cityCenter)), {
    dragging: false,
    zoomControl: false,
    scrollWheelZoom: false,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
    touchZoom: false,
  });

  useEffect(() => {
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    for (const s of spots) {
      if (s.kind === "hidden") {
        L.circle(s.at, { radius: HIDDEN_RADIUS_M, className: "map-hidden-area", interactive: false }).addTo(layer);
      } else {
        L.circleMarker(s.at, { radius: 5, className: `map-dot map-dot-${spotTone(s)}`, interactive: false }).addTo(layer);
      }
    }
    applyView(map, box ? { bounds: box } : viewFor(spots, cityCenter));
    return () => {
      layer.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, spots, bbox, cityCenter?.join()]);

  return (
    // Not a <button>: the map's attribution links can't sit inside one.
    <div
      className="map-preview"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen())}
      aria-label="Show the results on a map"
    >
      <div ref={el} className="map-canvas-el" />
      <span className="map-preview-cta btn btn-primary btn-sm">
        <MapIcon /> Show on map
      </span>
    </div>
  );
}

// ---------- Full-screen map ----------

export function ResultsMap({
  title,
  cards,
  deals,
  search,
  nights,
  budget,
  cityCenter,
  loading,
  onSearchArea,
  onShowHiddenDeals,
  onClose,
}: {
  title: string;
  cards: PropertyCard[];
  deals: SpecialDeal[];
  search: SearchState;
  nights: number;
  budget: number | null;
  cityCenter: LatLngTuple | null;
  loading: boolean;
  /** "west,south,east,north" of what the guest is looking at. */
  onSearchArea: (bbox: string) => void;
  onShowHiddenDeals: () => void;
  onClose: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const spots = useMemo(() => toSpots(cards, deals), [cards, deals]);
  const unpinned = cards.length - spots.filter((s) => s.kind === "card").length;
  const map = useLeafletMap(el, () => {
    const box = parseBbox(search.bbox);
    return box ? { bounds: box } : viewFor(spots, cityCenter);
  });
  const [selected, setSelected] = useState<string>();
  const [hovered, setHovered] = useState<string>();
  const [moved, setMoved] = useState(false);
  const markers = useRef(new Map<string, L.Marker>());
  const listRef = useRef<HTMLDivElement>(null);

  // Close with Escape, and keep the page behind from scrolling.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  useEffect(() => {
    if (!map) return;
    const off = onUserMove(map, () => setMoved(true));
    const clear = () => setSelected(undefined);
    map.on("click", clear);
    return () => {
      off();
      map.off("click", clear);
    };
  }, [map]);

  // Markers, rebuilt when the results change.
  useEffect(() => {
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    markers.current.clear();
    for (const s of spots) {
      if (s.kind === "hidden") L.circle(s.at, { radius: HIDDEN_RADIUS_M, className: "map-hidden-area", interactive: false }).addTo(layer);
      const m = L.marker(s.at, { icon: labelIcon(spotLabel(s), spotTone(s)), keyboard: true, title: s.kind === "card" ? s.card.name : spotLabel(s), riseOnHover: true })
        .on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          setSelected(s.key);
        })
        .addTo(layer);
      markers.current.set(s.key, m);
    }
    return () => {
      layer.remove();
      markers.current.clear();
    };
  }, [map, spots]);

  // Fit new results into view, unless the guest is searching an area they chose on the map.
  useEffect(() => {
    if (!map || search.bbox) return;
    applyView(map, viewFor(spots, cityCenter));
    setMoved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, spots, search.bbox]);

  // Highlight the selected or hovered stay.
  useEffect(() => {
    const active = hovered ?? selected;
    for (const s of spots) {
      const m = markers.current.get(s.key);
      if (!m) continue;
      m.setIcon(labelIcon(spotLabel(s), spotTone(s), s.key === active));
      m.setZIndexOffset(s.key === active ? 1000 : 0);
    }
  }, [hovered, selected, spots]);

  // A marker clicked on the map: bring its row into view in the list.
  useEffect(() => {
    listRef.current?.querySelector(".is-selected")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  // Undefined once the selected stay drops out of the results.
  const current = spots.find((s) => s.key === selected);

  const focus = (s: Spot) => {
    setSelected(s.key);
    if (map && !map.getBounds().pad(-0.15).contains(s.at)) quietly(map, () => map.setView(s.at, Math.max(map.getZoom(), 13), { animate: false }));
  };

  const searchHere = () => {
    if (!map) return;
    setMoved(false);
    setSelected(undefined);
    onSearchArea(bboxOf(map));
  };

  return (
    <div className="map-overlay" role="dialog" aria-modal="true" aria-label={`Map of stays: ${title}`}>
      <header className="map-overlay-head">
        <MapIcon size={20} color="var(--brand)" />
        <div className="spacer" style={{ minWidth: 0 }}>
          <h2>{title}</h2>
          <p className="small muted">
            {plural(cards.length, "stay")} to book
            {deals.length > 0 && <> · {plural(deals.length, "hidden deal")}</>}
            {unpinned > 0 && <> · {unpinned} not on the map yet</>}
          </p>
        </div>
        <div className="map-legend small hide-sm">
          <span><i className="lg-standard" /> {budget !== null ? "Close to your budget" : "List price"}</span>
          <span><i className="lg-instant" /> Instant deal</span>
          {deals.length > 0 && <span><i className="lg-hidden" /> Hidden deals (area only)</span>}
        </div>
        <button className="btn btn-icon" onClick={onClose} aria-label="Close the map">
          <X />
        </button>
      </header>

      <div className="map-overlay-body">
        <div className="map-list" ref={listRef}>
          {spots.length === 0 && !loading && (
            <p className="muted small" style={{ padding: 16 }}>
              Nothing to show here. Zoom out or move the map, then search this area.
            </p>
          )}
          {spots.map((s) =>
            s.kind === "card" ? (
              <button
                key={s.key}
                type="button"
                className={`map-list-item${s.key === selected ? " is-selected" : ""}`}
                onMouseEnter={() => setHovered(s.key)}
                onMouseLeave={() => setHovered(undefined)}
                onClick={() => focus(s)}
              >
                <img src={sized(s.card.photos[0], 200)} alt="" loading="lazy" />
                <span className="map-list-text">
                  <b>{s.card.name}</b>
                  <span className="small muted">
                    {propertyTypeLabel[s.card.type]} · {s.card.area}
                  </span>
                  <span className="row small" style={{ gap: 6 }}>
                    {s.card.rating > 0 && <span className="rating-score rating-score-sm">{s.card.rating.toFixed(1)}</span>}
                    {s.card.kind === "Instant" && (
                      <span className="badge badge-success">
                        <Zap /> Instant
                      </span>
                    )}
                    <span className="spacer" />
                    <b>{money(s.card.payTotal)}</b>
                  </span>
                </span>
              </button>
            ) : (
              <button
                key={s.key}
                type="button"
                className={`map-list-item map-list-hidden${s.key === selected ? " is-selected" : ""}`}
                onMouseEnter={() => setHovered(s.key)}
                onMouseLeave={() => setHovered(undefined)}
                onClick={() => focus(s)}
              >
                <span className="map-list-hidden-icon">
                  <EyeOff />
                </span>
                <span className="map-list-text">
                  <b>{s.deals.length === 1 ? "A hidden deal" : `${s.deals.length} hidden deals`}</b>
                  <span className="small muted">Around {s.deals[0].area}, {s.deals[0].city}</span>
                </span>
              </button>
            ),
          )}
        </div>

        <div className="map-box map-main">
          <div ref={el} className="map-canvas-el" />
          {moved && (
            <button type="button" className="btn btn-primary map-search-area" onClick={searchHere}>
              <Search /> Search this area
            </button>
          )}
          {loading && <div className="map-loading">Updating…</div>}
          {current && (
            <div className="map-selected card">
              <button className="btn btn-icon btn-sm map-selected-close" onClick={() => setSelected(undefined)} aria-label="Close">
                <X />
              </button>
              {current.kind === "card" ? (
                <SelectedStay p={current.card} search={search} nights={nights} />
              ) : (
                <SelectedHidden deals={current.deals} budget={budget} onShow={onShowHiddenDeals} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SelectedStay({ p, search, nights }: { p: PropertyCard; search: SearchState; nights: number }) {
  const instant = p.kind === "Instant";
  const href = propertyLink(p.id, search, p.roomTypeId);
  return (
    <div className="map-selected-stay">
      <Link to={href} className="map-selected-img">
        <img src={sized(p.photos[0], 400)} alt="" />
      </Link>
      <div className="map-selected-body">
        <div className="row" style={{ gap: 6 }}>
          <span className="small muted">{propertyTypeLabel[p.type]}</span>
          <Stars count={p.stars} />
        </div>
        <Link to={href} className="map-selected-name">
          {p.name}
        </Link>
        <span className="small muted">
          <MapPin size={12} style={{ verticalAlign: -1 }} /> {p.area}, {p.city} · {p.roomTypeName}
        </span>
        <Rating score={p.rating} reviews={p.reviewCount} compact />
        <div className="row" style={{ alignItems: "flex-end", marginTop: "auto" }}>
          <div className="spacer">
            {instant && <div className="price-was">{money(p.listTotal)}</div>}
            <b className="map-selected-price">{money(p.payTotal)}</b>
            <div className="small muted">{plural(nights, "night")}{instant && " · confirmed instantly"}</div>
          </div>
          <Link to={href} className={`btn btn-sm ${instant ? "btn-success" : "btn-primary"}`}>
            See stay <ArrowRight />
          </Link>
        </div>
      </div>
    </div>
  );
}

function SelectedHidden({ deals, budget, onShow }: { deals: SpecialDeal[]; budget: number | null; onShow: () => void }) {
  const d = deals[0];
  const types = [...new Set(deals.map((x) => propertyTypeLabel[x.type]))].join(", ");
  return (
    <div className="map-selected-hidden">
      <span className="tier-icon tone-brand">
        <EyeOff />
      </span>
      <div className="stack" style={{ ["--gap" as string]: "6px" }}>
        <b>{deals.length === 1 ? "A hidden deal" : `${deals.length} hidden deals`} around {d.area}</b>
        <span className="small muted">
          {types} in {d.city}. Their owners may accept {budget !== null ? money(budget) : "your budget"}. We only show the area until an owner says yes.
        </span>
        <button type="button" className="btn btn-sm" onClick={onShow}>
          See hidden deals <ArrowRight />
        </button>
      </div>
    </div>
  );
}
