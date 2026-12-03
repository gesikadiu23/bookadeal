import { useMemo, useState } from "react";
import { CalendarCheck, XCircle } from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { BookingStatusBadge } from "../../components/StatusBadge";
import { Badge, Empty, ErrorNote, Loading, useToast } from "../../components/ui";
import { api } from "../../lib/api";
import { bookingSourceLabel, dateRange, money, parseDate } from "../../lib/format";
import { sized } from "../../lib/images";
import type { Booking, BookingSource, BookingStatus } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";
import { ConfirmDialog, FilterTabs, SearchBox, matches } from "./adminShared";

type Tab = BookingStatus | "All";

const sourceTone: Record<BookingSource, "neutral" | "success" | "brand"> = {
  ListPrice: "neutral",
  InstantDeal: "success",
  AcceptedOffer: "brand",
  AcceptedCounter: "brand",
};

export default function AdminBookings() {
  const list = useAsync(() => api.get<Booking[]>("/api/admin/bookings"), []);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("All");
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState<Booking | null>(null);

  const all = list.data ?? [];
  const count = (s: Tab) => (s === "All" ? all.length : all.filter((b) => b.status === s).length);
  const rows = useMemo(
    () =>
      all.filter(
        (b) => (tab === "All" || b.status === tab) && matches(q, b.reference, b.guestEmail, b.guestName, b.property.name, b.property.city),
      ),
    [all, tab, q],
  );

  return (
    <>
      <PageHeader title="Bookings" subtitle="Every stay booked on bookadeal, at list price or through a deal." />
      <section className="card">
        <FilterTabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "All", label: "All", count: count("All") },
            { value: "Confirmed", label: "Confirmed", count: count("Confirmed") },
            { value: "Completed", label: "Completed", count: count("Completed") },
            { value: "Cancelled", label: "Cancelled", count: count("Cancelled") },
          ]}
        />
        <div className="admin-toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Search by reference, guest email or property" />
        </div>

        {list.error ? (
          <div className="card-body">
            <ErrorNote message={list.error} onRetry={list.reload} />
          </div>
        ) : !list.data ? (
          <Loading />
        ) : rows.length === 0 ? (
          <Empty icon={<CalendarCheck />} title="No bookings match">
            Try another tab or search term.
          </Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table admin-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Guest</th>
                    <th>Property</th>
                    <th>Dates</th>
                    <th className="num">Nights</th>
                    <th>Pricing</th>
                    <th className="num">List → paid</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <span className="ref">{b.reference}</span>
                      </td>
                      <td>
                        <div className="cell-text">
                          <b>{b.guestName ?? "–"}</b>
                          <span>{b.guestEmail}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-main">
                          {b.property.photo ? <img className="thumb" src={sized(b.property.photo, 120)} alt="" /> : <div className="thumb" />}
                          <div className="cell-text">
                            <b>{b.property.name}</b>
                            <span>{b.property.city}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-text">
                          <b>{dateRange(b.checkIn, b.checkOut)}</b>
                          <span>
                            {parseDate(b.checkIn).getFullYear()} · {b.rooms} {b.rooms === 1 ? "room" : "rooms"}, {b.guests} {b.guests === 1 ? "guest" : "guests"}
                          </span>
                        </div>
                      </td>
                      <td className="num">{b.nights}</td>
                      <td>
                        <Badge tone={sourceTone[b.source]}>{bookingSourceLabel[b.source]}</Badge>
                      </td>
                      <td className="num">
                        <div className="price-pair">
                          {b.savings > 0 && <s>{money(b.listTotal)}</s>}
                          <b>{money(b.paidTotal)}</b>
                        </div>
                      </td>
                      <td>
                        <BookingStatusBadge status={b.status} />
                      </td>
                      <td>
                        <div className="cell-actions">
                          {b.status === "Confirmed" && (
                            <button className="btn btn-danger btn-sm" onClick={() => setConfirm(b)}>
                              <XCircle />
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              Showing {rows.length} of {all.length} bookings · {money(rows.filter((b) => b.status !== "Cancelled").reduce((a, b) => a + b.paidTotal, 0))} paid, cancellations excluded
            </div>
          </>
        )}
      </section>

      {confirm && (
        <ConfirmDialog
          title={`Cancel booking ${confirm.reference}?`}
          confirmLabel="Cancel booking"
          danger
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            const updated = await api.post<Booking>(`/api/admin/bookings/${confirm.id}/cancel`);
            list.setData((xs) => xs?.map((x) => (x.id === updated.id ? updated : x)));
            toast(`Booking ${updated.reference} is cancelled.`);
          }}
        >
          {confirm.guestName ?? "The guest"}'s stay at {confirm.property.name} ({dateRange(confirm.checkIn, confirm.checkOut)}, {money(confirm.paidTotal)}) will be
          cancelled and the dates freed up. This can't be undone.
        </ConfirmDialog>
      )}
    </>
  );
}
