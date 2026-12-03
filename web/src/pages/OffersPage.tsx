import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, HandCoins, Lock, MessageSquareQuote } from "lucide-react";
import { OfferStatusBadge } from "../components/StatusBadge";
import { Empty, ErrorNote, Loading, Modal, Stars, useToast } from "../components/ui";
import { api } from "../lib/api";
import { dateRange, longDate, money, plural, propertyTypeLabel, relativeTime } from "../lib/format";
import { sized } from "../lib/images";
import type { Booking, GuestOffer } from "../lib/types";
import { useAction, useAsync } from "../lib/useAsync";

const open = (o: GuestOffer) => o.status === "Pending" || o.status === "Countered";

/** Offers the guest sent, grouped by the batch they were sent in. */
export default function OffersPage() {
  const offers = useAsync(() => api.get<GuestOffer[]>("/api/offers/mine"), []);
  const [confirm, setConfirm] = useState<{ offer: GuestOffer; kind: "accept" | "decline" | "withdraw" } | null>(null);

  const batches = useMemo(() => {
    const map = new Map<string, GuestOffer[]>();
    for (const o of offers.data ?? []) map.set(o.batchId, [...(map.get(o.batchId) ?? []), o]);
    return [...map.values()].sort((a, b) => Number(b.some(open)) - Number(a.some(open)) || b[0].createdAt.localeCompare(a[0].createdAt));
  }, [offers.data]);

  return (
    <div className="container" style={{ maxWidth: 960, paddingTop: 32 }}>
      <div className="row" style={{ alignItems: "flex-end", marginBottom: 20 }}>
        <div className="spacer">
          <h1>My offers</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            Offers you sent to hidden special deals. The property is revealed once an owner accepts.
          </p>
        </div>
        <Link to="/trips" className="btn">
          My trips
        </Link>
      </div>

      <ErrorNote message={offers.error} onRetry={offers.reload} />
      {offers.loading ? (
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
          Search with a budget and look for the special deals section: owners there may accept less than their list price.
        </Empty>
      ) : (
        batches.map((batch) => <Batch key={batch[0].batchId} offers={batch} onAction={(offer, kind) => setConfirm({ offer, kind })} />)
      )}

      {confirm && (
        <ConfirmDialog
          offer={confirm.offer}
          kind={confirm.kind}
          onClose={() => setConfirm(null)}
          onDone={() => {
            setConfirm(null);
            offers.reload();
          }}
        />
      )}
    </div>
  );
}

function Batch({ offers, onAction }: { offers: GuestOffer[]; onAction: (o: GuestOffer, kind: "accept" | "decline" | "withdraw") => void }) {
  const first = offers[0];
  const booked = offers.find((o) => o.status === "Accepted" || o.status === "CounterAccepted");
  const openCount = offers.filter(open).length;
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
        ) : openCount > 0 ? (
          <span className="badge badge-warning badge-lg">{openCount} waiting</span>
        ) : (
          <span className="badge badge-neutral badge-lg">Closed</span>
        )}
      </div>
      {offers.map((o) => (
        <div key={o.id} className="offer-row">
          <div className="offer-icon">{o.property?.photo ? <img src={sized(o.property.photo, 200)} alt="" /> : <Lock size={20} />}</div>
          <div style={{ minWidth: 0 }}>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <b>
                {o.property ? (
                  <Link to={`/property/${o.property.id}`}>{o.property.name}</Link>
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
              {o.anonymous.city}
              {o.anonymous.rating > 0 && ` · rated ${o.anonymous.rating.toFixed(1)}`}
              {open(o) && ` · reply due ${relativeTime(o.expiresAt)}`}
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {o.status === "Pending" && (
              <button className="btn btn-sm btn-subtle" onClick={() => onAction(o, "withdraw")}>
                Withdraw
              </button>
            )}
            {o.bookingId && (
              <Link to={`/bookings/${o.bookingId}`} className="btn btn-sm btn-tint">
                View booking <ArrowRight />
              </Link>
            )}
          </div>

          {o.status === "Countered" && o.counterAmount !== null && (
            <div className="counter-box">
              <div>
                <div className="small muted">Owner's counter-offer</div>
                <div className="price-now" style={{ fontSize: 22 }}>
                  {money(o.counterAmount)}
                </div>
                <div className="small muted">you offered {money(o.amount)}</div>
              </div>
              {o.ownerMessage && (
                <p className="quote">
                  <MessageSquareQuote size={14} style={{ verticalAlign: -2, marginRight: 4 }} />“{o.ownerMessage}”
                </p>
              )}
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-sm" onClick={() => onAction(o, "decline")}>
                  Decline
                </button>
                <button className="btn btn-sm btn-primary" onClick={() => onAction(o, "accept")}>
                  Accept {money(o.counterAmount)}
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
      ))}
    </section>
  );
}

function ConfirmDialog({ offer, kind, onClose, onDone }: { offer: GuestOffer; kind: "accept" | "decline" | "withdraw"; onClose: () => void; onDone: () => void }) {
  const action = useAction();
  const toast = useToast();
  const navigate = useNavigate();

  const run = async () => {
    if (kind === "accept") {
      const booking = await action.run(() => api.post<Booking>(`/api/offers/${offer.id}/accept-counter`));
      if (booking) {
        toast(`Booked! ${booking.property.name} is yours.`);
        navigate(`/bookings/${booking.id}?new=1`);
      }
      return;
    }
    const path = kind === "decline" ? "decline-counter" : "withdraw";
    const ok = await action.run(() => api.post<GuestOffer>(`/api/offers/${offer.id}/${path}`));
    if (ok) {
      toast(kind === "decline" ? "Counter-offer declined." : "Offer withdrawn.");
      onDone();
    }
  };

  const copy = {
    accept: {
      title: `Book for ${money(offer.counterAmount)}?`,
      body: "Your stay will be confirmed at the owner's counter price, and any other offers you sent for these dates will be withdrawn.",
      button: `Accept and book`,
    },
    decline: { title: "Decline the counter-offer?", body: "The owner won't be able to send another one for this offer.", button: "Decline" },
    withdraw: { title: "Withdraw this offer?", body: "The owner will no longer be able to accept it.", button: "Withdraw" },
  }[kind];

  return (
    <Modal
      title={copy.title}
      subtitle={`${dateRange(offer.checkIn, offer.checkOut)} · ${plural(offer.guests, "guest")}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Back
          </button>
          <button className={`btn ${kind === "accept" ? "btn-primary" : "btn-danger"}`} disabled={action.busy} onClick={run}>
            {action.busy ? "Working…" : copy.button}
          </button>
        </>
      }
    >
      <p className="muted">{copy.body}</p>
      <div style={{ marginTop: 12 }}>
        <ErrorNote message={action.error} />
      </div>
    </Modal>
  );
}
