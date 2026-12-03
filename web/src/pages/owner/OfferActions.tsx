import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { CalendarDays, Check, Clock, MessageSquareQuote, Reply, Users, X } from "lucide-react";
import { api } from "../../lib/api";
import { dateRange, money, openOfferStatuses, plural, relativeTime, timeLeft } from "../../lib/format";
import { sized } from "../../lib/images";
import type { OwnerOffer } from "../../lib/types";
import { useAction } from "../../lib/useAsync";
import { useNow } from "../../lib/useNow";
import { Avatar, ErrorNote, Modal, useToast } from "../../components/ui";
import { OfferStatusBadge } from "../../components/StatusBadge";

export type OfferAction = "accept" | "counter" | "decline";

const isOpen = (o: OwnerOffer) => openOfferStatuses.includes(o.status);

function expiryText(o: OwnerOffer, now: number): string {
  if (new Date(o.expiresAt).getTime() <= now) return "Time's up";
  const left = timeLeft(o.expiresAt, now);
  if (o.status === "Countered") return `Guest has ${left} to take your counter`;
  if (o.status === "Accepted" || o.status === "CounterAccepted") return `Unlocked for the guest · ${left} left to book`;
  return `Answer within ${left}`;
}

/** One guest offer, as the host sees it: who, what, how far below list price, and what to do. */
export function OfferCard({
  offer,
  onAction,
  compact = false,
}: {
  offer: OwnerOffer;
  onAction?: (offer: OwnerOffer, action: OfferAction) => void;
  compact?: boolean;
}) {
  const savings = offer.listTotal - offer.amount;
  const now = useNow(1000, isOpen(offer));
  const urgent = offer.status === "Pending" && new Date(offer.expiresAt).getTime() - now < 60_000;
  return (
    <article className={`card own-offer${compact ? " own-offer-compact" : ""}`}>
      <div className="own-offer-top">
        <Avatar name={offer.guestName} size={36} />
        <div className="spacer" style={{ minWidth: 0 }}>
          <div className="strong">{offer.guestName}</div>
          <div className="small muted">Sent {relativeTime(offer.createdAt)}</div>
        </div>
        {offer.status === "Pending" ? <span className="badge badge-warning">Needs your answer</span> : <OfferStatusBadge status={offer.status} />}
      </div>

      <div className="own-offer-body">
        <div className="own-offer-trip">
          <Link to={`/property/${offer.property.id}`} className="own-offer-property">
            {offer.property.photo ? (
              <img className="thumb" src={sized(offer.property.photo, 120)} alt="" />
            ) : (
              <span className="thumb" />
            )}
            <span style={{ minWidth: 0 }}>
              <b>{offer.property.name}</b>
              <span className="small muted">
                {offer.roomTypeName ? `${offer.rooms > 1 ? `${offer.rooms} × ` : ""}${offer.roomTypeName} · ` : ""}
                {offer.property.area ? `${offer.property.area}, ` : ""}
                {offer.property.city}
              </span>
            </span>
          </Link>
          <div className="own-offer-facts">
            <span className="chip">
              <CalendarDays />
              {dateRange(offer.checkIn, offer.checkOut)} · {plural(offer.nights, "night")}
            </span>
            <span className="chip">
              <Users />
              {plural(offer.guests, "guest")}
              {offer.rooms > 1 ? ` · ${plural(offer.rooms, "room")}` : ""}
            </span>
          </div>
        </div>

        <div className="own-offer-price">
          <span className="small muted">
            List <s>{money(offer.listTotal)}</s>
          </span>
          <span className="own-offer-amount">{money(offer.amount)}</span>
          <span className="badge badge-brand">
            −{offer.discountPercent.toFixed(offer.discountPercent % 1 ? 1 : 0)}% · {money(savings)} off
          </span>
          {offer.counterAmount !== null && (
            <span className="small own-offer-counter">
              <Reply /> You countered {money(offer.counterAmount)}
            </span>
          )}
        </div>
      </div>

      {!compact && offer.guestMessage && (
        <blockquote className="own-offer-quote">
          <MessageSquareQuote />
          <span>{offer.guestMessage}</span>
        </blockquote>
      )}
      {!compact && offer.ownerMessage && (
        <div className="small muted own-offer-reply">
          <b>Your reply:</b> {offer.ownerMessage}
        </div>
      )}

      {isOpen(offer) && (
        <div className="own-offer-foot">
          <span className={`small own-expiry${urgent ? " urgent" : ""}`}>
            <Clock />
            {expiryText(offer, now)}
          </span>
          <span className="spacer" />
          {offer.status === "Pending" && onAction && (
            <>
              <button className="btn btn-sm btn-subtle" onClick={() => onAction(offer, "decline")}>
                <X /> Decline
              </button>
              <button className="btn btn-sm" onClick={() => onAction(offer, "counter")}>
                <Reply /> Counter
              </button>
              <button className="btn btn-sm btn-primary" onClick={() => onAction(offer, "accept")}>
                <Check /> Accept
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

/** Holds the accept / counter / decline dialogs. Render `modal` once and call `start` from any offer card. */
export function useOfferActions(onDone: () => void): {
  start: (offer: OwnerOffer, action: OfferAction) => void;
  modal: ReactNode;
} {
  const [target, setTarget] = useState<{ offer: OwnerOffer; action: OfferAction }>();
  const close = () => setTarget(undefined);
  const finish = () => {
    close();
    onDone();
  };

  let modal: ReactNode = null;
  if (target?.action === "accept") modal = <AcceptModal offer={target.offer} onClose={close} onDone={finish} />;
  if (target?.action === "counter") modal = <CounterModal offer={target.offer} onClose={close} onDone={finish} />;
  if (target?.action === "decline") modal = <DeclineModal offer={target.offer} onClose={close} onDone={finish} />;

  return { start: (offer, action) => setTarget({ offer, action }), modal };
}

function TripSummary({ offer }: { offer: OwnerOffer }) {
  return (
    <dl className="own-summary">
      <dt>Guest</dt>
      <dd>{offer.guestName}</dd>
      <dt>Property</dt>
      <dd>{offer.property.name}</dd>
      <dt>Room</dt>
      <dd>
        {offer.rooms > 1 ? `${offer.rooms} × ` : ""}
        {offer.roomTypeName}
      </dd>
      <dt>Dates</dt>
      <dd>
        {dateRange(offer.checkIn, offer.checkOut)} · {plural(offer.nights, "night")} · {plural(offer.guests, "guest")}
      </dd>
      <dt>Your list price</dt>
      <dd>{money(offer.listTotal)}</dd>
      <dt>Guest's offer</dt>
      <dd className="strong">
        {money(offer.amount)} <span className="muted">(−{offer.discountPercent}%)</span>
      </dd>
    </dl>
  );
}

function AcceptModal({ offer, onClose, onDone }: { offer: OwnerOffer; onClose: () => void; onDone: () => void }) {
  const { busy, error, run } = useAction();
  const toast = useToast();
  const accept = async () => {
    const ok = await run(() => api.post<OwnerOffer>(`/api/owner/offers/${offer.id}/accept`));
    if (ok) {
      toast(`Accepted. ${offer.guestName} can now book ${dateRange(offer.checkIn, offer.checkOut)} at ${money(offer.amount)}.`);
      onDone();
    }
  };
  return (
    <Modal
      title="Accept this offer?"
      subtitle="Your place unlocks for this guest at their price, with its name and photos. It's booked when they confirm."
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={accept} disabled={busy}>
            <Check /> Accept {money(offer.amount)}
          </button>
        </>
      }
    >
      <div className="stack">
        <TripSummary offer={offer} />
        <div className="alert alert-brand">
          <Check />
          <span>
            If they book, the total is <b>{money(offer.amount)}</b>. Platform commission is taken from this amount.
          </span>
        </div>
        <ErrorNote message={error} />
      </div>
    </Modal>
  );
}

function CounterModal({ offer, onClose, onDone }: { offer: OwnerOffer; onClose: () => void; onDone: () => void }) {
  const mid = Math.round((offer.amount + offer.listTotal) / 2 / 5) * 5;
  const suggestions = Array.from(
    new Set([mid, Math.round((offer.listTotal * 0.95) / 5) * 5, Math.round((offer.amount * 1.05) / 5) * 5]),
  )
    .filter((v) => v > offer.amount && v < offer.listTotal)
    .sort((a, b) => a - b);

  const [amount, setAmount] = useState<string>(String(suggestions[1] ?? suggestions[0] ?? ""));
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();
  const toast = useToast();

  const value = Number(amount);
  const invalid =
    !amount || Number.isNaN(value)
      ? "Enter an amount."
      : value <= offer.amount
        ? `Must be more than the guest's offer of ${money(offer.amount)}.`
        : value >= offer.listTotal
          ? `Must be below your list price of ${money(offer.listTotal)}.`
          : undefined;

  const send = async () => {
    if (invalid) return;
    const ok = await run(() =>
      api.post<OwnerOffer>(`/api/owner/offers/${offer.id}/counter`, { amount: value, message: message.trim() || null }),
    );
    if (ok) {
      toast(`Counter-offer of ${money(value)} sent to ${offer.guestName}.`);
      onDone();
    }
  };

  return (
    <Modal
      title="Make a counter-offer"
      subtitle={`${offer.guestName} offered ${money(offer.amount)} for ${plural(offer.nights, "night")}. Propose a price between that and your list price.`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={send} disabled={busy || !!invalid}>
            <Reply /> Send counter-offer
          </button>
        </>
      }
    >
      <div className="stack" style={{ ["--gap" as string]: "16px" }}>
        <div className="own-counter-range">
          <div>
            <span className="small muted">Guest's offer</span>
            <b>{money(offer.amount)}</b>
          </div>
          <div className="own-counter-bar" aria-hidden>
            <span
              style={{
                left: `${Math.min(100, Math.max(0, ((value - offer.amount) / (offer.listTotal - offer.amount)) * 100)) || 0}%`,
              }}
            />
          </div>
          <div style={{ textAlign: "right" }}>
            <span className="small muted">Your list price</span>
            <b>{money(offer.listTotal)}</b>
          </div>
        </div>
        <div className="field">
          <label htmlFor="counter-amount">Your price for the whole stay</label>
          <div className="input-affix">
            <span>€</span>
            <input
              id="counter-amount"
              className="input"
              type="number"
              inputMode="decimal"
              min={offer.amount + 1}
              max={offer.listTotal - 1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </div>
          {amount && invalid ? <span className="hint" style={{ color: "var(--danger)" }}>{invalid}</span> : (
            <span className="hint">
              {money(value / offer.nights)} per night · {Math.round(((offer.listTotal - value) / offer.listTotal) * 100)}% below list
            </span>
          )}
        </div>
        {suggestions.length > 0 && (
          <div className="row wrap" style={{ ["--gap" as string]: "6px" }}>
            <span className="small muted">Quick picks:</span>
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="chip chip-toggle"
                aria-pressed={value === s}
                onClick={() => setAmount(String(s))}
              >
                {money(s)}
              </button>
            ))}
          </div>
        )}
        <div className="field">
          <label htmlFor="counter-message">Message to the guest (optional)</label>
          <textarea
            id="counter-message"
            className="textarea"
            placeholder="e.g. I can do this price and add a late check-out."
            value={message}
            maxLength={500}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        <ErrorNote message={error} />
      </div>
    </Modal>
  );
}

function DeclineModal({ offer, onClose, onDone }: { offer: OwnerOffer; onClose: () => void; onDone: () => void }) {
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();
  const toast = useToast();
  const decline = async () => {
    const ok = await run(() =>
      api.post<OwnerOffer>(`/api/owner/offers/${offer.id}/decline`, { message: message.trim() || null }),
    );
    if (ok) {
      toast(`Offer from ${offer.guestName} declined.`, "info");
      onDone();
    }
  };
  return (
    <Modal
      title="Decline this offer?"
      subtitle="The guest is told the offer wasn't accepted. They never see your minimum price."
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Keep it
          </button>
          <button className="btn btn-danger" onClick={decline} disabled={busy}>
            <X /> Decline offer
          </button>
        </>
      }
    >
      <div className="stack">
        <TripSummary offer={offer} />
        <div className="field">
          <label htmlFor="decline-message">Message to the guest (optional)</label>
          <textarea
            id="decline-message"
            className="textarea"
            placeholder="e.g. Sorry, those dates are our busiest. Try us midweek!"
            value={message}
            maxLength={500}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        <ErrorNote message={error} />
      </div>
    </Modal>
  );
}
