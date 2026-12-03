import type { ReactNode } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  BadgePercent,
  CalendarCheck,
  CircleCheckBig,
  Handshake,
  Home,
  Inbox,
  Plane,
  Plus,
  ShieldCheck,
  Wallet,
  Zap,
} from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { Avatar, Empty, ErrorNote, Loading } from "../../components/ui";
import { useAuth } from "../../auth/AuthContext";
import { api } from "../../lib/api";
import { dateRange, money, parseDate, plural, weekdayDate } from "../../lib/format";
import type { OwnerSummary } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";
import { usePolling } from "../../lib/useNow";
import { OfferCard, useOfferActions } from "./OfferActions";

const monthShort = new Intl.DateTimeFormat("en-GB", { month: "short" });

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function OwnerDashboard() {
  const { user } = useAuth();
  const summary = useAsync(() => api.get<OwnerSummary>("/api/owner/summary"), []);
  const actions = useOfferActions(summary.reload);
  usePolling(summary.reload, 10000, true);
  const s = summary.data;
  const firstName = user?.fullName.split(" ")[0] ?? "there";

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle={
          s
            ? s.pendingOffers > 0
              ? `You have ${plural(s.pendingOffers, "offer")} waiting for an answer.`
              : "You're all caught up. No offers are waiting for you."
            : "Here's how your listings are doing."
        }
        actions={
          <Link to="/host/listings/new" className="btn btn-primary">
            <Plus /> Add listing
          </Link>
        }
      />

      {summary.loading && !s && <Loading />}
      <ErrorNote message={summary.error} onRetry={summary.reload} />

      {s && (
        <>
          <section className="grid grid-3 own-kpis">
            <Kpi icon={<Home />} label="Live listings" value={String(s.activeListings)} foot={`${s.listings} in total`} />
            <Kpi
              icon={<Handshake />}
              label="Offers waiting"
              value={String(s.pendingOffers)}
              foot={s.pendingOffers ? <Link to="/host/offers">Answer them now →</Link> : "Nothing to answer"}
              highlight={s.pendingOffers > 0}
            />
            <Kpi icon={<CalendarCheck />} label="Upcoming stays" value={String(s.upcomingBookings)} foot="Confirmed, not yet checked out" />
            <Kpi
              icon={<Wallet />}
              label="Revenue this month"
              value={money(Math.round(s.revenueThisMonth))}
              foot={`${money(Math.round(s.revenueTotal))} all time · after commission`}
            />
            <Kpi
              icon={<BadgePercent />}
              label="Average discount given"
              value={`${s.averageDiscountPercent.toFixed(1)}%`}
              foot="On stays booked below list price"
            />
            <Kpi
              icon={<CircleCheckBig />}
              label="Offers you accept"
              value={`${s.offersAcceptedPercent}%`}
              foot="Of offers you've answered"
            />
          </section>

          <div className="own-dash-grid">
            <section className="card">
              <div className="card-header">
                <Inbox className="own-head-icon" />
                <h3 className="spacer">Offers waiting for you</h3>
                <Link to="/host/offers" className="btn btn-sm btn-subtle">
                  All offers <ArrowRight />
                </Link>
              </div>
              <div className="card-body stack">
                {s.latestOffers.length === 0 ? (
                  <Empty icon={<Handshake />} title="No offers right now">
                    When a guest's budget lands in your "you decide" range, their offer shows up here.
                  </Empty>
                ) : (
                  s.latestOffers.map((o) => <OfferCard key={o.id} offer={o} onAction={actions.start} compact />)
                )}
              </div>
            </section>

            <div className="stack" style={{ ["--gap" as string]: "16px" }}>
              <section className="card">
                <div className="card-header">
                  <Plane className="own-head-icon" />
                  <h3 className="spacer">Next arrivals</h3>
                  <Link to="/host/bookings" className="btn btn-sm btn-subtle">
                    Bookings <ArrowRight />
                  </Link>
                </div>
                {s.nextArrivals.length === 0 ? (
                  <Empty icon={<CalendarCheck />} title="No arrivals coming up" />
                ) : (
                  <ul className="own-arrivals">
                    {s.nextArrivals.map((b) => (
                      <li key={b.id}>
                        <div className="own-arrival-date" title={weekdayDate(b.checkIn)}>
                          <b>{parseDate(b.checkIn).getDate()}</b>
                          <span>{monthShort.format(parseDate(b.checkIn))}</span>
                        </div>
                        <Avatar name={b.guestName ?? "Guest"} />
                        <div className="spacer" style={{ minWidth: 0 }}>
                          <div className="strong own-ellipsis">{b.guestName}</div>
                          <div className="small muted own-ellipsis">
                            {b.property.name} · {b.roomTypeName} · {dateRange(b.checkIn, b.checkOut)} · {plural(b.guests, "guest")}
                          </div>
                        </div>
                        <span className="strong nowrap">{money(b.paidTotal)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <TierExplainer />
            </div>
          </div>
        </>
      )}
      {actions.modal}
    </>
  );
}

function Kpi({
  icon,
  label,
  value,
  foot,
  highlight,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  foot?: ReactNode;
  highlight?: boolean;
}) {
  return (
    <div className={`card stat${highlight ? " own-kpi-hot" : ""}`}>
      <span className="stat-label">
        {icon}
        {label}
      </span>
      <span className="stat-value">{value}</span>
      {foot && <span className="stat-foot">{foot}</span>}
    </div>
  );
}

/** How the two discount tiers work, from the host's side. */
export function TierExplainer() {
  return (
    <section className="card own-explainer">
      <h3>How deals work</h3>
      <p className="small muted">Every listing has a list price and two discount tiers you control.</p>
      <ol>
        <li>
          <span className="own-tier-dot own-tier-instant">
            <Zap />
          </span>
          <div>
            <b>Instant approval</b>
            <p className="small muted">
              A guest's budget that is at or above this floor books straight away. They see it as "€20 off".
            </p>
          </div>
        </li>
        <li>
          <span className="own-tier-dot own-tier-manual">
            <Handshake />
          </span>
          <div>
            <b>Your approval</b>
            <p className="small muted">
              Budgets between the two floors appear as an anonymous special deal. The guest's search sends you their offer
              and you have a few minutes to accept, counter or decline it.
            </p>
          </div>
        </li>
        <li>
          <span className="own-tier-dot own-tier-hidden">
            <ShieldCheck />
          </span>
          <div>
            <b>Floors stay private</b>
            <p className="small muted">Guests never see your minimum prices, only their own offer and your list price.</p>
          </div>
        </li>
      </ol>
    </section>
  );
}
