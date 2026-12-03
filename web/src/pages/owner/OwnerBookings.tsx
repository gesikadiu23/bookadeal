import { Fragment, useMemo, useState } from "react";
import { Link } from "react-router";
import { CalendarX2, MessageSquareQuote, Search } from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { BookingStatusBadge } from "../../components/StatusBadge";
import { Avatar, Badge, Empty, ErrorNote, Loading } from "../../components/ui";
import { api } from "../../lib/api";
import { bookingSourceLabel, dateRange, money, plural, type Tone } from "../../lib/format";
import { sized } from "../../lib/images";
import type { Booking, BookingSource } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";

type Scope = "upcoming" | "past" | "cancelled" | "all";

const sourceTone: Record<BookingSource, Tone> = {
  ListPrice: "neutral",
  InstantDeal: "success",
  AcceptedOffer: "brand",
  AcceptedCounter: "brand",
};

export default function OwnerBookings() {
  const [scope, setScope] = useState<Scope>("upcoming");
  const [query, setQuery] = useState("");
  const bookings = useAsync(() => api.get<Booking[]>("/api/owner/bookings", { scope }), [scope]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bookings.data ?? [];
    const filtered = q
      ? list.filter((b) =>
          [b.reference, b.guestName, b.guestEmail, b.property.name].some((v) => v?.toLowerCase().includes(q)),
        )
      : list;
    // Past stays read best newest first; upcoming ones soonest first (as the API returns them).
    return scope === "past" || scope === "cancelled" ? [...filtered].reverse() : filtered;
  }, [bookings.data, query, scope]);

  const totals = useMemo(() => {
    const live = rows.filter((b) => b.status !== "Cancelled");
    return {
      paid: live.reduce((s, b) => s + b.paidTotal, 0),
      savings: live.reduce((s, b) => s + b.savings, 0),
    };
  }, [rows]);

  const tabs: { key: Scope; label: string }[] = [
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
    { key: "cancelled", label: "Cancelled" },
    { key: "all", label: "All" },
  ];

  return (
    <>
      <PageHeader title="Bookings" subtitle="Every confirmed stay across your listings, and how its price was reached." />

      <div className="card">
        <div className="own-offers-toolbar">
          <div className="tabs" role="tablist">
            {tabs.map((t) => (
              <button key={t.key} role="tab" aria-selected={scope === t.key} onClick={() => setScope(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="input-affix own-search">
            <span>
              <Search size={15} />
            </span>
            <input
              className="input"
              placeholder="Search guest, reference or listing"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {bookings.loading && !bookings.data && <Loading />}
        {bookings.error && (
          <div className="card-body">
            <ErrorNote message={bookings.error} onRetry={bookings.reload} />
          </div>
        )}

        {bookings.data && rows.length === 0 && (
          <Empty icon={<CalendarX2 />} title={query ? "No matches" : "No bookings here yet"}>
            {query
              ? "Try another name or reference."
              : scope === "upcoming"
                ? "Confirmed stays that haven't checked out yet appear here."
                : "Nothing to show for this view."}
          </Empty>
        )}

        {rows.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="table own-bookings-table">
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Listing</th>
                    <th>Stay</th>
                    <th>Priced as</th>
                    <th className="num">Paid</th>
                    <th className="num">Discount given</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => (
                    <Fragment key={b.id}>
                      <tr className={b.guestNote ? "has-note" : undefined}>
                        <td>
                          <div className="row" style={{ ["--gap" as string]: "10px" }}>
                            <Avatar name={b.guestName ?? "Guest"} />
                            <div style={{ minWidth: 0 }}>
                              <div className="strong">{b.guestName}</div>
                              <div className="small muted">{b.guestEmail}</div>
                              <div className="small subtle own-ref">{b.reference}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <Link to={`/property/${b.property.id}`} className="row own-table-property" style={{ ["--gap" as string]: "10px" }}>
                            {b.property.photo ? <img className="thumb" src={sized(b.property.photo, 120)} alt="" /> : <span className="thumb" />}
                            <span className="own-ellipsis">{b.property.name}</span>
                          </Link>
                        </td>
                        <td className="nowrap">
                          <div className="strong">{dateRange(b.checkIn, b.checkOut)}</div>
                          <div className="small muted">
                            {b.rooms > 1 ? `${b.rooms} × ` : ""}
                            {b.roomTypeName} · {plural(b.nights, "night")} · {plural(b.guests, "guest")}
                          </div>
                        </td>
                        <td>
                          <Badge tone={sourceTone[b.source]}>{bookingSourceLabel[b.source]}</Badge>
                        </td>
                        <td className="num strong">{money(b.paidTotal)}</td>
                        <td className="num">
                          {b.savings > 0 ? (
                            <>
                              {money(b.savings)}
                              <div className="small muted">{Math.round((b.savings / b.listTotal) * 100)}% off {money(b.listTotal)}</div>
                            </>
                          ) : (
                            <span className="muted">–</span>
                          )}
                        </td>
                        <td>
                          <BookingStatusBadge status={b.status} />
                        </td>
                      </tr>
                      {b.guestNote && (
                        <tr className="own-note-row">
                          <td colSpan={7}>
                            <span className="own-note">
                              <MessageSquareQuote /> {b.guestNote}
                            </span>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="own-table-foot small">
              <span className="muted">{plural(rows.length, "booking")}</span>
              <span className="spacer" />
              <span>
                Guests paid <b>{money(Math.round(totals.paid))}</b>
              </span>
              <span className="muted">·</span>
              <span>
                Discounts given <b>{money(Math.round(totals.savings))}</b>
              </span>
            </div>
          </>
        )}
      </div>
    </>
  );
}
