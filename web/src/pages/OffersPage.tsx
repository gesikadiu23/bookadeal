import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, HandCoins, Lock, MessageSquareQuote, Unlock } from "lucide-react";
import { OfferStatusBadge } from "../components/StatusBadge";
import { Empty, ErrorNote, Loading, Modal, Stars, useToast } from "../components/ui";
import { api, toQuery } from "../lib/api";
import { dateRange, longDate, money, openOfferStatuses, plural, propertyTypeLabel, timeLeft, unlockedOfferStatuses } from "../lib/format";
import { sized } from "../lib/images";
import { searchQuery } from "../lib/search";
import type { GuestOffer } from "../lib/types";
import { useAction, useAsync } from "../lib/useAsync";
import { useNow, usePolling } from "../lib/useNow";

const isOpen = (o: GuestOffer) => openOfferStatuses.includes(o.status);
const priceOf = (o: GuestOffer) => (o.status === "CounterAccepted" || (o.status === "Booked" && o.counterAmount) ? (o.counterAmount ?? o.amount) : o.amount);

function bookLink(o: GuestOffer) {
  const q = toQuery({ ...searchQuery({ checkIn: o.checkIn, checkOut: o.checkOut, rooms: o.rooms, guests: o.guests }), offer: String(o.id) });
  return { book: `/book/${o.property!.id}${q}`, property: `/property/${o.property!.id}${q}` };
}

/** Offers the guest's searches sent to hidden special deals, grouped by search, with what each owner said. */
export default function OffersPage() {
  const offers = useAsync(() => api.get<GuestOffer[]>("/api/offers/mine"), []);
  const [withdraw, setWithdraw] = useState<GuestOffer | null>(null);
  const all = offers.data ?? [];
  const waiting = all.some((o) => o.status === "Pending");
  const now = useNow(1000, all.some(isOpen));
  const reload = offers.reload;
  usePolling(useCallback(() => reload(), [reload]), 5000, waiting);

  const batches = useMemo(() => {
    const map = new Map<string, GuestOffer[]>();
    for (const o of all) map.set(o.batchId, [...(map.get(o.batchId) ?? []), o]);
    return [...map.values()].sort((a, b) => Number(b.some(isOpen)) - Number(a.some(isOpen)) || b[0].createdAt.localeCompare(a[0].createdAt));
  }, [all]);

  return (
    <div className="container" style={{ maxWidth: 960, paddingTop: 32 }}>
      <div className="row" style={{ alignItems: "flex-end", marginBottom: 20 }}>
        <div className="spacer">
          <h1>My offers</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            When you search with a budget, it goes to hidden stays whose owners might accept it. Here's what each one said.
          </p>
        </div>
        <Link to="/trips" className="btn">
          My trips
        </Link>
      </div>

      <ErrorNote message={offers.error} onRetry={offers.reload} />
      {offers.loading && !offers.data ? (
        <Loading />
      ) : batches.length === 0 ? (
        <Empty
          icon={<HandCoins />}
          title="No offers yet"
          action={
            <Link to="/" className="btn btn-primary">
              Search with a budget
            </Link>
          }
        >
          Search with a budget while signed in. If hidden stays might accept it, we send your offer to them automatically.
        </Empty>
      ) : (
        batches.map((batch) => <Batch key={batch[0].batchId} offers={batch} now={now} onChanged={offers.reload} onWithdraw={setWithdraw} />)
      )}

      {withdraw && (
        <WithdrawDialog
          offer={withdraw}
          onClose={() => setWithdraw(null)}
          onDone={() => {
            setWithdraw(null);
            offers.reload();
          }}
        />
      )}
    </div>
  );
}

function Batch({ offers, now, onChanged, onWithdraw }: { offers: GuestOffer[]; now: number; onChanged: () => void; onWithdraw: (o: GuestOffer) => void }) {
  const first = offers[0];
  const booked = offers.find((o) => o.status === "Booked");
  const unlocked = offers.filter((o) => unlockedOfferStatuses.includes(o.status)).length;
  const waiting = offers.filter((o) => o.status === "Pending" || o.status === "Countered").length;
  return (
    <section className="card batch">
      <div className="batch-head">
        <div className="spacer">
          <b>
            {money(first.amount)} for {dateRange(first.checkIn, first.checkOut)}
          </b>
          <div className="small muted">
            {plural(first.nights, "night")} · {plural(first.guests, "guest")} · sent to {plural(offers.length, "owner")} on {longDate(first.createdAt)}
          </div>
        </div>
        {booked ? (
          <span className="badge badge-success badge-lg">Booked</span>
        ) : unlocked > 0 ? (
          <span className="badge badge-success badge-lg">{unlocked} unlocked</span>
        ) : waiting > 0 ? (
          <span className="badge badge-warning badge-lg">{waiting} waiting</span>
        ) : (
          <span className="badge badge-neutral badge-lg">Closed</span>
        )}
      </div>
      {offers.map((o) => (
        <OfferRow key={o.id} o={o} now={now} onChanged={onChanged} onWithdraw={onWithdraw} />
      ))}
    </section>
  );
}

function OfferRow({ o, now, onChanged, onWithdraw }: { o: GuestOffer; now: number; onChanged: () => void; onWithdraw: (o: GuestOffer) => void }) {
  const action = useAction();
  const toast = useToast();
  const links = o.property ? bookLink(o) : null;
  const open = isOpen(o) && new Date(o.expiresAt).getTime() > now;

  const counter = async (path: "take-counter" | "decline-counter") => {
    const ok = await action.run(() => api.post(`/api/offers/${o.id}/${path}`));
    if (ok) {
      toast(path === "take-counter" ? `Unlocked at ${money(o.counterAmount)}. Book it before the hold runs out.` : "Counter-offer declined.");
      onChanged();
    }
  };

  return (
    <div className="offer-row">
      <div className="offer-icon">{o.property?.photo ? <img src={sized(o.property.photo, 200)} alt="" /> : <Lock size={20} />}</div>
      <div style={{ minWidth: 0 }}>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <b>
            {o.property && links ? (
              <Link to={links.property}>{o.property.name}</Link>
            ) : (
              <>
                {o.anonymous.stars > 0 ? `${o.anonymous.stars}-star ` : ""}
                {propertyTypeLabel[o.anonymous.type].toLowerCase()} in {o.anonymous.area}
              </>
            )}
          </b>
          <Stars count={o.anonymous.stars} />
          <OfferStatusBadge status={o.status} />
        </div>
        <div className="small muted">
          {o.anonymous.roomTypeName && `${o.anonymous.roomTypeName} · `}
          {o.anonymous.city}
          {o.anonymous.rating > 0 && ` · rated ${o.anonymous.rating.toFixed(1)}`}
          {open && o.status === "Pending" && ` · owner has ${timeLeft(o.expiresAt, now)} to answer`}
          {open && unlockedOfferStatuses.includes(o.status) && ` · held for you for ${timeLeft(o.expiresAt, now)}`}
          {o.status === "Expired" && (o.respondedAt ? " · the unlocked price ran out" : " · no answer in time")}
        </div>
        {action.error && <div className="small" style={{ color: "var(--danger)" }}>{action.error}</div>}
      </div>
      <div className="row" style={{ gap: 8 }}>
        {o.status === "Pending" && open && (
          <button className="btn btn-sm btn-subtle" onClick={() => onWithdraw(o)}>
            Withdraw
          </button>
        )}
        {unlockedOfferStatuses.includes(o.status) && open && links && (
          <Link to={links.book} className="btn btn-sm btn-success">
            <Unlock /> Book at {money(priceOf(o))}
          </Link>
        )}
        {o.status === "Booked" && o.bookingId && (
          <Link to={`/bookings/${o.bookingId}`} className="btn btn-sm btn-tint">
            View booking <ArrowRight />
          </Link>
        )}
      </div>

      {o.status === "Countered" && open && o.counterAmount !== null && (
        <div className="counter-box">
          <div>
            <div className="small muted">Owner suggests</div>
            <div className="price-now" style={{ fontSize: 22 }}>
              {money(o.counterAmount)}
            </div>
            <div className="small muted">
              you offered {money(o.amount)} · {timeLeft(o.expiresAt, now)} left
            </div>
          </div>
          {o.ownerMessage && (
            <p className="quote">
              <MessageSquareQuote size={14} style={{ verticalAlign: -2, marginRight: 4 }} />“{o.ownerMessage}”
            </p>
          )}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-sm" disabled={action.busy} onClick={() => counter("decline-counter")}>
              No thanks
            </button>
            <button className="btn btn-sm btn-primary" disabled={action.busy} onClick={() => counter("take-counter")}>
              <Unlock /> Take {money(o.counterAmount)}
            </button>
          </div>
        </div>
      )}
      {o.status === "Declined" && o.ownerMessage && (
        <p className="small muted" style={{ gridColumn: "2 / -1" }}>
          Owner: “{o.ownerMessage}”
        </p>
      )}
    </div>
  );
}

function WithdrawDialog({ offer, onClose, onDone }: { offer: GuestOffer; onClose: () => void; onDone: () => void }) {
  const action = useAction();
  const toast = useToast();
  const run = async () => {
    const ok = await action.run(() => api.post(`/api/offers/${offer.id}/withdraw`));
    if (ok) {
      toast("Offer withdrawn.");
      onDone();
    }
  };
  return (
    <Modal
      title="Withdraw this offer?"
      subtitle={`${dateRange(offer.checkIn, offer.checkOut)} · ${money(offer.amount)}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Keep it
          </button>
          <button className="btn btn-danger" disabled={action.busy} onClick={run}>
            {action.busy ? "Withdrawing…" : "Withdraw"}
          </button>
        </>
      }
    >
      <p className="muted">The owner will no longer be able to accept it.</p>
      <div style={{ marginTop: 12 }}>
        <ErrorNote message={action.error} />
      </div>
    </Modal>
  );
}
