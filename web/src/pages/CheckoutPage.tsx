import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { CalendarCheck2, CreditCard, Mail, ShieldCheck, UserRound, Zap } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { Steps } from "../components/Steps";
import { ErrorNote, Loading, Stars } from "../components/ui";
import { api, toQuery } from "../lib/api";
import { dateRange, money, nightsBetween, plural, propertyTypeLabel, weekdayDate } from "../lib/format";
import { sized } from "../lib/images";
import { readSearch, searchQuery } from "../lib/search";
import type { Booking, PropertyDetail } from "../lib/types";
import { useAction, useAsync } from "../lib/useAsync";

/** Step 4: review and confirm. The price is quoted again by the server when the booking is created. */
export default function CheckoutPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const s = useMemo(() => readSearch(params), [params]);
  const [note, setNote] = useState("");
  const [agree, setAgree] = useState(true);
  const action = useAction();

  const detail = useAsync(
    () => api.get<PropertyDetail>(`/api/properties/${id}`, { checkIn: s.checkIn, checkOut: s.checkOut, rooms: s.rooms, guests: s.guests, budget: s.budget }),
    [id, params.toString()],
  );

  if (detail.loading) return <Loading />;
  if (!detail.data) return <div className="container" style={{ paddingTop: 40 }}><ErrorNote message={detail.error} onRetry={detail.reload} /></div>;

  const p = detail.data;
  const q = p.quote;
  const nights = nightsBetween(s.checkIn, s.checkOut);
  const instant = q?.kind === "Instant";

  const confirm = async () => {
    const booking = await action.run(() =>
      api.post<Booking>("/api/bookings", {
        propertyId: p.id,
        checkIn: s.checkIn,
        checkOut: s.checkOut,
        rooms: s.rooms,
        guests: s.guests,
        budget: instant ? s.budget : null,
        note: note.trim() || null,
      }),
    );
    if (booking) navigate(`/bookings/${booking.id}?new=1`, { replace: true });
  };

  return (
    <div className="container" style={{ paddingTop: 28 }}>
      <Steps current={4} />
      <h1 style={{ marginTop: 20 }}>Confirm your stay</h1>
      <p className="muted" style={{ marginTop: 6 }}>
        Check the details, add a note for your host, and you're done. No card needed.
      </p>

      <div className="checkout">
        <div className="stack" style={{ gap: 16 }}>
          <section className="card">
            <div className="card-header">
              <UserRound size={18} color="var(--brand)" />
              <h3>Who's staying</h3>
            </div>
            <div className="card-body grid grid-2">
              <div className="field">
                <label>Lead guest</label>
                <input className="input" value={user?.fullName ?? ""} readOnly />
              </div>
              <div className="field">
                <label>Email for confirmation</label>
                <div className="input-affix">
                  <span>
                    <Mail size={14} />
                  </span>
                  <input className="input" value={user?.email ?? ""} readOnly />
                </div>
              </div>
              <div className="field" style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="note">Note for your host (optional)</label>
                <textarea
                  id="note"
                  className="textarea"
                  maxLength={500}
                  placeholder="Arrival time, special requests, anything they should know."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <CreditCard size={18} color="var(--brand)" />
              <h3>Payment</h3>
            </div>
            <div className="card-body stack" style={{ gap: 12 }}>
              <div className="alert alert-brand">
                <ShieldCheck />
                <div>
                  <b>Pay at the property.</b> Your booking is confirmed now and you pay your host on arrival, in cash or by card.
                </div>
              </div>
              <div className="alert">
                <CalendarCheck2 />
                <div>
                  <b>Free cancellation until the day before check-in.</b> Cancel any time from My trips.
                </div>
              </div>
              <label className="check">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                I agree to the house rules and the cancellation policy.
              </label>
            </div>
          </section>

          <ErrorNote message={action.error} />
          {q && !q.available && <div className="alert alert-warning">Sorry, this stay was just taken for these dates.</div>}

          <div className="row">
            <Link to={`/property/${p.id}${toQuery(searchQuery(s))}`} className="btn btn-lg">
              Back
            </Link>
            <button className={`btn btn-lg ${instant ? "btn-success" : "btn-primary"} btn-glow spacer`} disabled={!agree || action.busy || !q?.available} onClick={confirm}>
              {instant && <Zap />} {action.busy ? "Confirming…" : `Confirm booking · ${money(q?.payTotal)}`}
            </button>
          </div>
        </div>

        <aside className="card summary-card">
          <img src={sized(p.photos[0], 800)} alt="" />
          <div className="card-body stack" style={{ gap: 14 }}>
            <div>
              <div className="row" style={{ gap: 8 }}>
                <span className="badge badge-brand">{propertyTypeLabel[p.type]}</span>
                <Stars count={p.stars} />
              </div>
              <h3 style={{ marginTop: 8 }}>{p.name}</h3>
              <div className="small muted">
                {p.area}, {p.city}
              </div>
            </div>
            <div className="grid grid-2" style={{ gap: 10 }}>
              <div>
                <div className="small muted">Check-in</div>
                <b>{weekdayDate(s.checkIn)}</b>
              </div>
              <div>
                <div className="small muted">Check-out</div>
                <b>{weekdayDate(s.checkOut)}</b>
              </div>
            </div>
            <div className="small muted">
              {dateRange(s.checkIn, s.checkOut)} · {plural(nights, "night")} · {plural(s.guests, "guest")} · {plural(s.rooms, "room")}
            </div>
            {q && (
              <div className="breakdown">
                <div className="breakdown-row">
                  <span>List price</span>
                  <span>{money(q.listTotal)}</span>
                </div>
                {instant && (
                  <div className="breakdown-row saving">
                    <span>Instant deal at your budget</span>
                    <span>−{money(q.savings)}</span>
                  </div>
                )}
                <div className="breakdown-row total">
                  <span>You pay</span>
                  <span>{money(q.payTotal)}</span>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
