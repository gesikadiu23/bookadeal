import { useMemo, useState } from "react";
import { HandCoins } from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { OfferStatusBadge } from "../../components/StatusBadge";
import { Empty, ErrorNote, Loading } from "../../components/ui";
import { api } from "../../lib/api";
import { dateRange, money, offerStatusLabel, relativeTime } from "../../lib/format";
import type { OfferStatus, OwnerOffer } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";
import { SearchBox, dayOf, matches } from "./adminShared";

const statuses: OfferStatus[] = [
  "Pending",
  "Countered",
  "Accepted",
  "CounterAccepted",
  "Declined",
  "CounterDeclined",
  "Expired",
  "Withdrawn",
  "Superseded",
];

const isOpen = (s: OfferStatus) => s === "Pending" || s === "Countered";

export default function AdminOffers() {
  const list = useAsync(() => api.get<OwnerOffer[]>("/api/admin/offers"), []);
  const [status, setStatus] = useState<OfferStatus | "" | "open">("");
  const [q, setQ] = useState("");

  const all = list.data ?? [];
  const rows = useMemo(
    () =>
      all.filter(
        (o) =>
          (status === "" || (status === "open" ? isOpen(o.status) : o.status === status)) &&
          matches(q, o.guestName, o.property.name, o.property.city),
      ),
    [all, status, q],
  );
  const open = all.filter((o) => isOpen(o.status)).length;

  return (
    <>
      <PageHeader
        title="Offers"
        subtitle={list.data ? `${all.length} offers sent by guests · ${open} still open` : "Offers guests sent to special deals, and how owners answered."}
      />
      <section className="card">
        <div className="admin-toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Search by guest or property" />
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as OfferStatus | "" | "open")} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="open">Open (waiting for a reply)</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {offerStatusLabel[s]}
              </option>
            ))}
          </select>
        </div>

        {list.error ? (
          <div className="card-body">
            <ErrorNote message={list.error} onRetry={list.reload} />
          </div>
        ) : !list.data ? (
          <Loading />
        ) : rows.length === 0 ? (
          <Empty icon={<HandCoins />} title="No offers match">
            Try another status or search term.
          </Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table admin-table">
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Property</th>
                    <th>Dates</th>
                    <th className="num">List total</th>
                    <th className="num">Offer</th>
                    <th className="num">Discount</th>
                    <th className="num">Counter</th>
                    <th>Status</th>
                    <th>Sent</th>
                    <th>Expires</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o.id}>
                      <td className="strong">{o.guestName}</td>
                      <td>
                        <div className="cell-text">
                          <b>{o.property.name}</b>
                          <span>{o.property.city}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-text">
                          <b>{dateRange(o.checkIn, o.checkOut)}</b>
                          <span>
                            {o.nights} {o.nights === 1 ? "night" : "nights"} · {o.guests} {o.guests === 1 ? "guest" : "guests"}
                          </span>
                        </div>
                      </td>
                      <td className="num muted">{money(o.listTotal)}</td>
                      <td className="num strong">{money(o.amount)}</td>
                      <td className="num">−{o.discountPercent.toFixed(1)}%</td>
                      <td className="num">{o.counterAmount !== null ? money(o.counterAmount) : <span className="subtle">–</span>}</td>
                      <td>
                        <OfferStatusBadge status={o.status} />
                      </td>
                      <td title={new Date(o.createdAt).toLocaleString()}>{dayOf(o.createdAt)}</td>
                      <td title={new Date(o.expiresAt).toLocaleString()}>
                        {isOpen(o.status) ? relativeTime(o.expiresAt) : <span className="subtle">–</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              Showing {rows.length} of {all.length} offers
            </div>
          </>
        )}
      </section>
    </>
  );
}
