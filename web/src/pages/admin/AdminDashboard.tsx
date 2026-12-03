import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  BadgePercent,
  Building2,
  CalendarCheck,
  Check,
  ExternalLink,
  HandCoins,
  Landmark,
  ListChecks,
  Sparkles,
  Table2,
  TrendingDown,
  Users,
  Wallet,
} from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { Empty, ErrorNote, Loading, Stars, useToast } from "../../components/ui";
import { api } from "../../lib/api";
import { money, propertyTypeLabel, shortDate } from "../../lib/format";
import { sized } from "../../lib/images";
import type { AdminProperty, AdminStats, BookingSource } from "../../lib/types";
import { useAsync, type AsyncState } from "../../lib/useAsync";
import { compactCount, compactMoney, dayOf, notifyReviewChanged } from "./adminShared";
import { ColumnChart } from "./ColumnChart";

const sources: { key: BookingSource; name: string; detail: string }[] = [
  { key: "ListPrice", name: "List price", detail: "Paid the full price" },
  { key: "InstantDeal", name: "Instant deal", detail: "Budget met the owner's automatic floor" },
  { key: "AcceptedOffer", name: "Offer accepted", detail: "Owner approved the guest's budget" },
  { key: "AcceptedCounter", name: "Counter-offer accepted", detail: "Guest took the owner's counter" },
];

export default function AdminDashboard() {
  const stats = useAsync(() => api.get<AdminStats>("/api/admin/stats"), []);
  const queue = useAsync(() => api.get<AdminProperty[]>("/api/admin/properties", { status: "PendingReview" }), []);

  return (
    <>
      <PageHeader title="Overview" subtitle="Bookings, deals and listings across bookadeal." />
      {stats.error ? (
        <ErrorNote message={stats.error} onRetry={stats.reload} />
      ) : !stats.data ? (
        <Loading />
      ) : (
        <>
          <Kpis s={stats.data} />
          <div className="admin-grid">
            <TrendCard s={stats.data} />
            <SourcesCard s={stats.data} />
          </div>
        </>
      )}
      <div style={{ marginTop: 16 }}>
        <ReviewQueue
          state={queue}
          onChanged={() => {
            queue.reload();
            stats.reload();
            notifyReviewChanged();
          }}
        />
      </div>
    </>
  );
}

function Kpi({ icon, label, value, foot }: { icon: ReactNode; label: string; value: string; foot: ReactNode }) {
  return (
    <div className="card stat">
      <div className="stat-label">
        {icon}
        {label}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}

function Kpis({ s }: { s: AdminStats }) {
  return (
    <div className="admin-kpis">
      <Kpi icon={<Wallet />} label="Gross booking value" value={compactMoney(s.grossBookingValue)} foot="Paid by guests, cancellations excluded" />
      <Kpi
        icon={<Landmark />}
        label="Commission earned"
        value={compactMoney(s.commission)}
        foot={
          <>
            <b>{s.grossBookingValue > 0 ? ((s.commission / s.grossBookingValue) * 100).toFixed(1) : "0"}%</b> of booking value
          </>
        }
      />
      <Kpi icon={<CalendarCheck />} label="Bookings" value={compactCount(s.bookings)} foot="Confirmed and completed stays" />
      <Kpi icon={<BadgePercent />} label="Average discount" value={`${s.averageDiscountPercent.toFixed(1)}%`} foot="Below list price, on discounted bookings" />
      <Kpi
        icon={<HandCoins />}
        label="Open offers"
        value={compactCount(s.offersOpen)}
        foot={
          <>
            Waiting for an owner or guest · <b>{compactCount(s.offersTotal)}</b> sent in total
          </>
        }
      />
      <Kpi icon={<ListChecks />} label="Offer acceptance" value={`${s.offersAcceptedPercent}%`} foot="Of offers an owner answered" />
      <Kpi
        icon={<Users />}
        label="Users"
        value={compactCount(s.users)}
        foot={
          <>
            <b>{compactCount(s.guests)}</b> guests · <b>{compactCount(s.owners)}</b> owners
          </>
        }
      />
      <Kpi
        icon={<Building2 />}
        label="Live listings"
        value={compactCount(s.activeProperties)}
        foot={
          <>
            <b>{s.pendingReview}</b> in review · {compactCount(s.properties)} in total
          </>
        }
      />
    </div>
  );
}

function TrendCard({ s }: { s: AdminStats }) {
  const [measure, setMeasure] = useState<"revenue" | "bookings">("revenue");
  const [asTable, setAsTable] = useState(false);
  const points = s.last30Days.map((d) => ({
    key: d.date,
    label: shortDate(d.date),
    value: measure === "revenue" ? d.revenue : d.bookings,
  }));
  const revenue = s.last30Days.reduce((a, d) => a + d.revenue, 0);
  const bookings = s.last30Days.reduce((a, d) => a + d.bookings, 0);
  const title = measure === "revenue" ? "Booking value per day" : "Bookings per day";

  return (
    <section className="card chart-card">
      <div className="card-header">
        <div className="spacer">
          <h3>{title}</h3>
          <div className="chart-sub">Last 30 days, by the day the booking was made</div>
        </div>
        <div className="segmented" role="group" aria-label="Measure">
          <button aria-pressed={measure === "revenue"} onClick={() => setMeasure("revenue")}>
            Value
          </button>
          <button aria-pressed={measure === "bookings"} onClick={() => setMeasure("bookings")}>
            Bookings
          </button>
        </div>
        <button className="btn btn-subtle btn-sm" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)} title="Show as a table">
          <Table2 />
          {asTable ? "Chart" : "Table"}
        </button>
      </div>
      <div className="card-body">
        {asTable ? (
          <div className="chart-table">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th className="num">Bookings</th>
                  <th className="num">Booking value</th>
                </tr>
              </thead>
              <tbody>
                {[...s.last30Days].reverse().map((d) => (
                  <tr key={d.date}>
                    <td>{shortDate(d.date)}</td>
                    <td className="num">{d.bookings}</td>
                    <td className="num">{money(d.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ColumnChart
            data={points}
            kind={measure === "revenue" ? "money" : "count"}
            ariaLabel={`${title} over the last 30 days. Total ${measure === "revenue" ? money(revenue) : `${bookings} bookings`}.`}
          />
        )}
      </div>
      <div className="chart-foot">
        <span>
          <b>{money(revenue)}</b> booked
        </span>
        <span>
          <b>{bookings}</b> bookings
        </span>
        <span>
          <b>{bookings ? money(Math.round(revenue / bookings)) : "–"}</b> average booking
        </span>
      </div>
    </section>
  );
}

function SourcesCard({ s }: { s: AdminStats }) {
  const total = sources.reduce((a, x) => a + (s.bookingsBySource[x.key] ?? 0), 0);
  const deals = total - (s.bookingsBySource.ListPrice ?? 0);
  const share = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <section className="card">
      <div className="card-header">
        <div className="spacer">
          <h3>How guests booked</h3>
          <div className="chart-sub">All bookings by pricing route, cancellations excluded</div>
        </div>
      </div>
      <div className="card-body">
        {total === 0 ? (
          <Empty icon={<CalendarCheck />} title="No bookings yet" />
        ) : (
          <>
            <div className="meter-list" role="list">
              {sources.map((x) => {
                const n = s.bookingsBySource[x.key] ?? 0;
                return (
                  <div key={x.key} className="meter-row" role="listitem" aria-label={`${x.name}: ${n} bookings, ${share(n)}%`}>
                    <div className="meter-name">
                      {x.name}
                      <span>{x.detail}</span>
                    </div>
                    <div className="meter-figure">
                      <b>{n.toLocaleString("en-IE")}</b>
                      <span>{share(n)}%</span>
                    </div>
                    <div className="meter-track">
                      <div className="meter-fill" style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="insight">
              {deals > 0 ? <Sparkles /> : <TrendingDown />}
              <span>
                <b>{share(deals)}%</b> of bookings were made below list price, through an instant deal, an accepted offer or a counter-offer.
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function ReviewQueue({ state, onChanged }: { state: AsyncState<AdminProperty[]>; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);

  const approve = async (p: AdminProperty) => {
    setBusy(p.id);
    try {
      await api.post(`/api/admin/properties/${p.id}/status`, { status: "Active" });
      toast(`${p.name} is now live.`);
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't approve the listing.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <h3 className="spacer">
          Waiting for review
          {!!state.data?.length && (
            <span className="badge badge-warning" style={{ marginLeft: 10 }}>
              {state.data.length}
            </span>
          )}
        </h3>
        <Link className="btn btn-subtle btn-sm" to="/admin/properties">
          All properties
        </Link>
      </div>
      {state.error ? (
        <div className="card-body">
          <ErrorNote message={state.error} onRetry={state.reload} />
        </div>
      ) : !state.data ? (
        <Loading />
      ) : state.data.length === 0 ? (
        <Empty icon={<Check />} title="Nothing to review">
          New listings from owners appear here before they go live.
        </Empty>
      ) : (
        state.data.map((p) => (
          <div key={p.id} className="review-item">
            {p.photo ? <img className="thumb" src={sized(p.photo, 160)} alt="" /> : <div className="thumb" />}
            <div className="review-item-text">
              <b>{p.name}</b>
              <span>
                {propertyTypeLabel[p.type]} in {p.area ? `${p.area}, ` : ""}
                {p.city} · by {p.ownerName} · submitted {dayOf(p.createdAt)}
              </span>
            </div>
            <div className="cell-text" style={{ textAlign: "right" }}>
              <b>{money(p.basePricePerNight)} / night</b>
              <span>
                −{p.autoAcceptDiscountPercent}% instant · −{p.manualApprovalDiscountPercent}% approval
              </span>
            </div>
            <Stars count={p.stars} />
            <div className="cell-actions">
              <a className="btn btn-sm" href={`/property/${p.id}`} target="_blank" rel="noreferrer">
                <ExternalLink />
                View
              </a>
              <button className="btn btn-primary btn-sm" disabled={busy === p.id} onClick={() => approve(p)}>
                <Check />
                {busy === p.id ? "Approving…" : "Approve"}
              </button>
            </div>
          </div>
        ))
      )}
    </section>
  );
}
