import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Luggage, MapPin, Star } from "lucide-react";
import { BookingStatusBadge } from "../components/StatusBadge";
import { Empty, ErrorNote, Loading } from "../components/ui";
import { api } from "../lib/api";
import { bookingSourceLabel, dateRange, money, plural, today } from "../lib/format";
import { sized } from "../lib/images";
import type { Booking } from "../lib/types";
import { useAsync } from "../lib/useAsync";

type Tab = "upcoming" | "past" | "cancelled";

export default function TripsPage() {
  const trips = useAsync(() => api.get<Booking[]>("/api/bookings/mine"), []);
  const [tab, setTab] = useState<Tab>("upcoming");

  const groups = useMemo(() => {
    const all = trips.data ?? [];
    const t = today();
    return {
      upcoming: all.filter((b) => b.status === "Confirmed" && b.checkOut > t).sort((a, b) => a.checkIn.localeCompare(b.checkIn)),
      past: all.filter((b) => b.status === "Completed" || (b.status === "Confirmed" && b.checkOut <= t)),
      cancelled: all.filter((b) => b.status === "Cancelled"),
    };
  }, [trips.data]);

  const saved = (trips.data ?? []).filter((b) => b.status !== "Cancelled").reduce((sum, b) => sum + b.savings, 0);
  const list = groups[tab];

  return (
    <div className="container" style={{ maxWidth: 960, paddingTop: 32 }}>
      <div className="row" style={{ alignItems: "flex-end", marginBottom: 20 }}>
        <div className="spacer">
          <h1>My trips</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            {saved > 0 ? `You've saved ${money(saved)} against list prices with bookadeal.` : "Everything you've booked, in one place."}
          </p>
        </div>
        <Link to="/offers" className="btn">
          My offers
        </Link>
      </div>

      <div className="tabs" role="tablist" style={{ marginBottom: 20 }}>
        {(["upcoming", "past", "cancelled"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
            <span className="count">{groups[t].length}</span>
          </button>
        ))}
      </div>

      <ErrorNote message={trips.error} onRetry={trips.reload} />
      {trips.loading ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty
          icon={<Luggage />}
          title={tab === "upcoming" ? "No trips planned yet" : tab === "past" ? "No past stays" : "No cancelled bookings"}
          action={
            tab === "upcoming" && (
              <Link to="/" className="btn btn-primary">
                Find a stay
              </Link>
            )
          }
        >
          {tab === "upcoming" && "Set a budget and see what owners will do for it."}
        </Empty>
      ) : (
        list.map((b) => (
          <Link key={b.id} to={`/bookings/${b.id}`} className="trip" style={{ color: "inherit" }}>
            <img src={sized(b.property.photo, 500)} alt="" />
            <div className="trip-body">
              <div className="row" style={{ gap: 8 }}>
                <BookingStatusBadge status={b.status} />
                {b.savings > 0 && <span className="badge badge-success">{bookingSourceLabel[b.source]}</span>}
              </div>
              <h3>{b.property.name}</h3>
              <div className="result-loc">
                <MapPin /> {b.property.area}, {b.property.city}
              </div>
              <div className="small muted">
                {b.rooms > 1 ? `${b.rooms} × ` : ""}
                {b.roomTypeName} · {dateRange(b.checkIn, b.checkOut)} · {plural(b.nights, "night")} · {plural(b.guests, "guest")}
              </div>
            </div>
            <div className="trip-side">
              <span className="ref">{b.reference}</span>
              <div>
                {b.savings > 0 && <div className="price-was">{money(b.listTotal)}</div>}
                <div className="price-now" style={{ fontSize: 22 }}>
                  {money(b.paidTotal)}
                </div>
              </div>
              {b.canReview && (
                <span className="badge badge-warning">
                  <Star /> Leave a review
                </span>
              )}
            </div>
          </Link>
        ))
      )}
    </div>
  );
}
