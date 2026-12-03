import { useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { CalendarDays, Check, ChevronLeft, MapPin, Star, Users } from "lucide-react";
import { BookingStatusBadge } from "../components/StatusBadge";
import { ErrorNote, Loading, Modal, Stars, useToast } from "../components/ui";
import { api } from "../lib/api";
import { bookingSourceLabel, dateRange, longDate, money, plural, propertyTypeLabel, weekdayDate } from "../lib/format";
import { sized } from "../lib/images";
import type { Booking } from "../lib/types";
import { useAction, useAsync } from "../lib/useAsync";

export default function BookingPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const isNew = params.get("new") === "1";
  const booking = useAsync(() => api.get<Booking>(`/api/bookings/${id}`), [id]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const toast = useToast();
  const cancel = useAction();

  if (booking.loading && !booking.data) return <Loading />;
  if (!booking.data) return <div className="container" style={{ paddingTop: 40 }}><ErrorNote message={booking.error} onRetry={booking.reload} /></div>;
  const b = booking.data;

  const doCancel = async () => {
    const updated = await cancel.run(() => api.post<Booking>(`/api/bookings/${b.id}/cancel`));
    if (updated) {
      booking.setData(updated);
      setConfirmCancel(false);
      toast("Your booking was cancelled.");
    }
  };

  return (
    <div className="container" style={{ maxWidth: 860, paddingTop: 20 }}>
      <Link to="/trips" className="btn btn-subtle btn-sm" style={{ paddingLeft: 0 }}>
        <ChevronLeft /> My trips
      </Link>

      {isNew && b.status === "Confirmed" && (
        <div className="confirm-hero">
          <div className="check-circle">
            <Check />
          </div>
          <h1>You're going to {b.property.city}!</h1>
          <p className="muted" style={{ marginTop: 8 }}>
            Booking <span className="ref">{b.reference}</span> is confirmed. We've let {b.property.name} know you're coming.
          </p>
        </div>
      )}

      <article className="card" style={{ overflow: "hidden", marginTop: isNew ? 0 : 16 }}>
        <img src={sized(b.property.photo, 1200)} alt="" style={{ width: "100%", height: 240, objectFit: "cover" }} />
        <div className="card-body stack" style={{ gap: 18 }}>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <div className="spacer">
              <div className="row" style={{ gap: 8 }}>
                <span className="badge badge-brand">{propertyTypeLabel[b.property.type]}</span>
                <Stars count={b.property.stars} />
                <BookingStatusBadge status={b.status} />
              </div>
              <h2 style={{ marginTop: 8 }}>
                <Link to={`/property/${b.property.id}`} style={{ color: "var(--ink)" }}>
                  {b.property.name}
                </Link>
              </h2>
              <div className="result-loc" style={{ marginTop: 4 }}>
                <MapPin /> {b.property.area}, {b.property.city}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="small muted">Reference</div>
              <span className="ref">{b.reference}</span>
            </div>
          </div>

          <div className="grid grid-3">
            <Info icon={<CalendarDays />} label="Check-in" value={weekdayDate(b.checkIn)} />
            <Info icon={<CalendarDays />} label="Check-out" value={weekdayDate(b.checkOut)} />
            <Info icon={<Users />} label="Room and guests" value={`${b.rooms > 1 ? `${b.rooms} × ` : ""}${b.roomTypeName}, ${plural(b.guests, "guest")}`} />
          </div>

          <div className="breakdown card" style={{ padding: 16, boxShadow: "none" }}>
            <div className="breakdown-row">
              <span>
                List price · {plural(b.nights, "night")} ({dateRange(b.checkIn, b.checkOut)})
              </span>
              <span>{money(b.listTotal)}</span>
            </div>
            {b.savings > 0 && (
              <div className="breakdown-row saving">
                <span>{bookingSourceLabel[b.source]}</span>
                <span>−{money(b.savings)}</span>
              </div>
            )}
            <div className="breakdown-row total">
              <span>{b.status === "Cancelled" ? "Cancelled" : "Pay at the property"}</span>
              <span>{money(b.paidTotal)}</span>
            </div>
          </div>

          <div className="row wrap">
            <span className="small muted spacer">Booked on {longDate(b.createdAt)}</span>
            {b.canCancel && (
              <button className="btn btn-danger" onClick={() => setConfirmCancel(true)}>
                Cancel booking
              </button>
            )}
            <Link to={`/property/${b.property.id}`} className="btn">
              View property
            </Link>
          </div>
        </div>
      </article>

      {b.canReview && <ReviewForm booking={b} onDone={(updated) => booking.setData(updated)} />}
      {b.review && (
        <div className="card card-pad" style={{ marginTop: 16 }}>
          <div className="row">
            <span className="rating-score">{b.review.score}</span>
            <div className="spacer">
              <b>Your review</b>
              <p className="muted">{b.review.comment || "No comment"}</p>
            </div>
          </div>
        </div>
      )}

      {confirmCancel && (
        <Modal
          title="Cancel this booking?"
          subtitle={`${b.property.name} · ${dateRange(b.checkIn, b.checkOut)}`}
          onClose={() => setConfirmCancel(false)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmCancel(false)}>
                Keep it
              </button>
              <button className="btn btn-danger" disabled={cancel.busy} onClick={doCancel}>
                {cancel.busy ? "Cancelling…" : "Cancel booking"}
              </button>
            </>
          }
        >
          <p className="muted">Cancelling is free. If you booked a deal, the same price may not be available again.</p>
          <ErrorNote message={cancel.error} />
        </Modal>
      )}
    </div>
  );
}

function Info({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="fact">
      {icon}
      <div>
        <span>{label}</span>
        <b>{value}</b>
      </div>
    </div>
  );
}

export function ReviewForm({ booking, onDone }: { booking: Booking; onDone: (b: Booking) => void }) {
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState("");
  const action = useAction();
  const toast = useToast();
  const submit = async () => {
    const updated = await action.run(() => api.post<Booking>(`/api/bookings/${booking.id}/review`, { score, comment }));
    if (updated) {
      toast("Thanks for your review!");
      onDone(updated);
    }
  };
  return (
    <section className="card" style={{ marginTop: 16 }}>
      <div className="card-header">
        <Star size={18} color="var(--gold)" />
        <h3>How was {booking.property.name}?</h3>
      </div>
      <div className="card-body stack" style={{ gap: 14 }}>
        <div className="score-picker" role="group" aria-label="Score from 1 to 10">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button key={n} aria-pressed={score === n} onClick={() => setScore(n)}>
              {n}
            </button>
          ))}
        </div>
        <textarea className="textarea" placeholder="What did you love? What could be better?" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
        <ErrorNote message={action.error} />
        <div>
          <button className="btn btn-primary" disabled={!score || action.busy} onClick={submit}>
            Post review
          </button>
        </div>
      </div>
    </section>
  );
}
