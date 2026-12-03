import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  CalendarCheck,
  ExternalLink,
  Handshake,
  Home,
  ImageOff,
  MapPin,
  Pause,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { PropertyStatusBadge } from "../../components/StatusBadge";
import { Empty, ErrorNote, Loading, Stars, useToast } from "../../components/ui";
import { api } from "../../lib/api";
import { money, plural, propertyTypeLabel } from "../../lib/format";
import { sized } from "../../lib/images";
import type { OwnerProperty, PropertyStatus } from "../../lib/types";
import { useAction, useAsync } from "../../lib/useAsync";
import { tierSummary } from "./pricing";

type Filter = "all" | PropertyStatus;

export default function OwnerListings() {
  const listings = useAsync(() => api.get<OwnerProperty[]>("/api/owner/properties"), []);
  const [filter, setFilter] = useState<Filter>("all");
  const { busy, run } = useAction();
  const toast = useToast();

  const counts = useMemo(() => {
    const all = listings.data ?? [];
    return {
      all: all.length,
      Active: all.filter((p) => p.status === "Active").length,
      PendingReview: all.filter((p) => p.status === "PendingReview").length,
      Paused: all.filter((p) => p.status === "Paused").length,
      Suspended: all.filter((p) => p.status === "Suspended").length,
    };
  }, [listings.data]);

  const visible = (listings.data ?? []).filter((p) => filter === "all" || p.status === filter);

  const toggle = async (p: OwnerProperty) => {
    const action = p.status === "Active" ? "pause" : "resume";
    const updated = await run(() => api.post<OwnerProperty>(`/api/owner/properties/${p.id}/${action}`));
    if (updated) {
      listings.setData((xs) => xs?.map((x) => (x.id === p.id ? { ...x, status: updated.status } : x)));
      toast(action === "pause" ? `${p.name} is paused and hidden from search.` : `${p.name} is live again.`);
    } else {
      toast(`Couldn't ${action} ${p.name}. Please try again.`, "error");
    }
  };

  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "Active", label: "Live" },
    { key: "Paused", label: "Paused" },
    ...(counts.Suspended ? [{ key: "Suspended" as Filter, label: "Suspended" }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Listings"
        subtitle="Your properties, their prices and the deal tiers guests can book into."
        actions={
          <Link to="/host/listings/new" className="btn btn-primary">
            <Plus /> Add listing
          </Link>
        }
      />

      {listings.loading && !listings.data && <Loading />}
      <ErrorNote message={listings.error} onRetry={listings.reload} />

      {listings.data && listings.data.length === 0 && (
        <div className="card">
          <Empty
            icon={<Sparkles />}
            title="List your first property"
            action={
              <Link to="/host/listings/new" className="btn btn-primary btn-lg btn-glow">
                <Plus /> Add a listing
              </Link>
            }
          >
            Guests on bookadeal search with a budget. Set a list price and two discount tiers, and you'll get bookings
            that a fixed price would miss, without ever showing your lowest price.
          </Empty>
        </div>
      )}

      {listings.data && listings.data.length > 0 && (
        <>
          <div className="segmented own-filter" role="group" aria-label="Filter listings">
            {filters.map((f) => (
              <button key={f.key} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                {f.label} <span className="own-filter-count">{counts[f.key]}</span>
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="card">
              <Empty icon={<Home />} title="Nothing here">
                No listings with this status.
              </Empty>
            </div>
          ) : (
            <div className="own-listing-grid">
              {visible.map((p) => {
                const tiers = tierSummary(p.fromPrice, p);
                return (
                  <article key={p.id} className="card own-listing">
                    <Link to={`/host/listings/${p.id}`} className="own-listing-cover">
                      {p.photos[0] ? (
                        <img src={sized(p.photos[0], 640)} alt="" loading="lazy" />
                      ) : (
                        <span className="own-listing-nophoto">
                          <ImageOff />
                          No photos yet
                        </span>
                      )}
                      <span className="own-listing-status">
                        <PropertyStatusBadge status={p.status} />
                      </span>
                    </Link>
                    <div className="own-listing-body">
                      <div className="row" style={{ ["--gap" as string]: "8px" }}>
                        <span className="small muted">{propertyTypeLabel[p.type]}</span>
                        <Stars count={p.stars} />
                        <span className="spacer" />
                        {p.reviewCount > 0 && (
                          <span className="small own-rating">
                            <Star /> {p.rating.toFixed(1)} <span className="muted">({p.reviewCount})</span>
                          </span>
                        )}
                      </div>
                      <h3 className="own-ellipsis">{p.name}</h3>
                      <div className="small muted own-ellipsis">
                        <MapPin className="own-inline-icon" />
                        {p.area ? `${p.area}, ` : ""}
                        {p.city}
                      </div>
                      {p.latitude === null && (
                        <Link to={`/host/listings/${p.id}#location`} className="small own-nopin">
                          No map pin yet: guests can't find it on the map. Add one
                        </Link>
                      )}

                      <div className="own-listing-price">
                        <span>
                          {p.roomTypes.length > 1 && <span className="small muted">from </span>}
                          <b>{money(p.fromPrice)}</b>
                          <span className="small muted"> / night</span>
                          {p.roomTypes.length > 1 && <span className="small muted"> · {p.roomTypes.length} room types</span>}
                        </span>
                      </div>
                      <div className="own-tier-line">
                        <span className={`own-tier-pill own-tier-pill-instant${tiers.instant === null ? " off" : ""}`}>
                          <Zap />
                          {tiers.instant === null ? "No instant deals" : `Instant from ${money(tiers.instant)}`}
                        </span>
                        <span className={`own-tier-pill own-tier-pill-manual${tiers.manual === null ? " off" : ""}`}>
                          <Handshake />
                          {tiers.manual === null ? "No offers" : `You decide from ${money(tiers.manual)}`}
                        </span>
                      </div>

                      <div className="own-listing-stats">
                        <span>
                          <CalendarCheck /> {plural(p.upcomingBookings, "upcoming stay")}
                        </span>
                        <span className={p.pendingOffers ? "own-stat-hot" : undefined}>
                          <Handshake /> {plural(p.pendingOffers, "offer")} waiting
                        </span>
                      </div>
                    </div>
                    <div className="own-listing-actions">
                      <Link to={`/host/listings/${p.id}`} className="btn btn-sm">
                        <Pencil /> Edit
                      </Link>
                      {(p.status === "Active" || p.status === "Paused") && (
                        <button className="btn btn-sm btn-subtle" onClick={() => toggle(p)} disabled={busy}>
                          {p.status === "Active" ? (
                            <>
                              <Pause /> Pause
                            </>
                          ) : (
                            <>
                              <Play /> Resume
                            </>
                          )}
                        </button>
                      )}
                      <span className="spacer" />
                      <Link to={`/property/${p.id}`} className="btn btn-sm btn-subtle" title="View on site">
                        <ExternalLink /> View
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
