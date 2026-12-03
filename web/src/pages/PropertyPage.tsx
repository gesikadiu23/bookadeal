import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import {
  BedDouble,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Images,
  MapPin,
  MessageSquareQuote,
  TrendingDown,
  Unlock,
  UserRound,
  Users,
  X,
  Zap,
} from "lucide-react";
import { DateRangeCalendar, useDismiss } from "../components/DateRangePicker";
import { FacilityIcon, TagIcon } from "../components/icons";
import { Avatar, Empty, ErrorNote, Loading, Rating, Stars } from "../components/ui";
import { api, toQuery } from "../lib/api";
import { longDate, money, nightsBetween, plural, propertyTypeLabel, ratingWord, timeLeft, unlockedOfferStatuses, weekdayDate } from "../lib/format";
import { sized } from "../lib/images";
import { readSearch, searchQuery } from "../lib/search";
import type { LiveOffer, PropertyDetail } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import { useNow } from "../lib/useNow";

export default function PropertyPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const s = useMemo(() => readSearch(params), [params]);
  const hasDates = params.has("checkIn") && params.has("checkOut");

  const detail = useAsync(
    () =>
      api.get<PropertyDetail>(`/api/properties/${id}`, {
        checkIn: s.checkIn,
        checkOut: s.checkOut,
        rooms: s.rooms,
        guests: s.guests,
        budget: s.budget,
      }),
    [id, params.toString()],
  );
  const offerId = params.get("offer");
  const offer = useAsync(() => (offerId ? api.get<LiveOffer>(`/api/offers/${offerId}`).catch(() => null) : Promise.resolve(null)), [offerId]);
  const now = useNow(1000, !!offerId);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [showNights, setShowNights] = useState(false);
  const [showDates, setShowDates] = useState(false);
  const datesRef = useRef<HTMLDivElement>(null);
  const closeDates = useCallback(() => setShowDates(false), []);
  useDismiss(datesRef, showDates, closeDates);

  const update = (patch: Partial<typeof s>) => setParams(new URLSearchParams(toQuery(searchQuery({ ...s, ...patch })).slice(1)), { replace: true });

  if (detail.loading && !detail.data) return <Loading />;
  if (detail.error && !detail.data)
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        <ErrorNote message={detail.error} onRetry={detail.reload} />
      </div>
    );
  const p = detail.data!;
  const q = p.quote;
  const nights = nightsBetween(s.checkIn, s.checkOut);
  // Opened from an unlocked special deal: the owner's yes (or the counter the guest took) sets the price.
  const o =
    offer.data && unlockedOfferStatuses.includes(offer.data.status) && offer.data.property?.id === p.id && new Date(offer.data.expiresAt).getTime() > now
      ? offer.data
      : null;
  const instant = !o && q?.kind === "Instant";
  const view = o
    ? { list: o.listTotal, pay: o.payTotal, saving: o.listTotal - o.payTotal, label: o.counterAmount ? "Counter-offer you took" : "Your accepted offer" }
    : q
      ? { list: q.listTotal, pay: q.payTotal, saving: q.savings, label: instant ? "Instant deal" : null }
      : null;
  const discounted = !!o || instant;
  const overBudget = !!q && !o && s.budget !== null && !instant && q.payTotal > s.budget;
  const reserve = () => navigate(`/book/${p.id}${toQuery({ ...searchQuery({ ...s }), offer: o ? String(o.id) : null })}`);

  return (
    <div className="container" style={{ paddingTop: 20 }}>
      <div className="row small">
        <button className="btn btn-subtle btn-sm" style={{ paddingLeft: 0 }} onClick={() => navigate(-1)}>
          <ChevronLeft /> Back to results
        </button>
        <span className="muted">
          {p.country} › {p.city} › {p.area}
        </span>
      </div>

      <Gallery photos={p.photos} onOpen={setLightbox} />

      <div className="property-layout">
        <div>
          <div className="property-title">
            <div className="spacer">
              <div className="row" style={{ gap: 8, marginBottom: 6 }}>
                <span className="badge badge-brand">{propertyTypeLabel[p.type]}</span>
                <Stars count={p.stars} />
              </div>
              <h1>{p.name}</h1>
              <div className="result-loc" style={{ marginTop: 6, fontSize: 14 }}>
                <MapPin /> {p.address} · {p.distanceKm} km from {p.city} centre
              </div>
            </div>
            <Rating score={p.rating} reviews={p.reviewCount} />
          </div>

          <div className="facts">
            <Fact icon={<Users />} title={`Sleeps ${p.maxGuestsPerUnit}`} text="per room or unit" />
            <Fact icon={<BedDouble />} title={plural(p.bedrooms, "bedroom")} text={p.type === "Hotel" || p.type === "Hostel" ? "per room" : "in the unit"} />
            <Fact icon={<DoorOpen />} title={plural(p.units, "unit")} text="of this kind" />
            <Fact icon={<UserRound />} title={`Hosted by ${p.hostName}`} text="replies to offers within a day" />
          </div>

          <section>
            <h3 style={{ marginBottom: 10 }}>About this stay</h3>
            <p className="prose">{p.description}</p>
            {p.tags.length > 0 && (
              <div className="chip-row" style={{ marginTop: 16 }}>
                {p.tags.map((t) => (
                  <span key={t} className="chip">
                    <TagIcon name={t} /> {t}
                  </span>
                ))}
              </div>
            )}
          </section>

          <hr className="divider" style={{ margin: "28px 0" }} />

          <section>
            <h3 style={{ marginBottom: 16 }}>What's included</h3>
            <div className="amenities">
              {p.facilities.map((f) => (
                <div key={f} className="amenity">
                  <FacilityIcon name={f} /> {f}
                </div>
              ))}
            </div>
          </section>

          <hr className="divider" style={{ margin: "28px 0" }} />

          <section>
            <div className="row" style={{ marginBottom: 16 }}>
              <h3 className="spacer">Guest reviews</h3>
              {p.rating > 0 && (
                <span className="muted">
                  {ratingWord(p.rating)} · {p.reviewCount.toLocaleString()} reviews
                </span>
              )}
            </div>
            {p.reviews.length === 0 ? (
              <Empty icon={<MessageSquareQuote />} title="No written reviews yet" />
            ) : (
              <div className="review-grid">
                {p.reviews.map((r) => (
                  <div key={r.id} className="review">
                    <div className="review-head">
                      <Avatar name={r.guestName} />
                      <div>
                        <b>{r.guestName}</b>
                        <div className="small muted">{longDate(r.createdAt)}</div>
                      </div>
                      <span className="rating-score">{r.score}</span>
                    </div>
                    <p className="muted">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="card book-card">
          {o && (
            <div className="alert alert-success" style={{ marginBottom: 16 }}>
              <Unlock />
              <div>
                <b>{o.counterAmount ? "Counter-offer taken." : "The owner accepted your offer."}</b> This price is held for you for{" "}
                {timeLeft(o.expiresAt, now)}.
              </div>
            </div>
          )}
          {instant && (
            <div className="alert alert-success" style={{ marginBottom: 16 }}>
              <Zap />
              <div>
                <b>Instant deal.</b> The owner pre-approved your budget for these dates. Book now at your price.
              </div>
            </div>
          )}
          <div className="row" style={{ alignItems: "flex-end", marginBottom: 16 }}>
            <div className="spacer">
              {view ? (
                <>
                  {discounted && <div className="price-was">{money(view.list)}</div>}
                  <div className="price-now">{money(view.pay)}</div>
                  <div className="price-for">
                    total for {plural(nights, "night")}
                    {s.rooms > 1 && `, ${plural(s.rooms, "room")}`}
                  </div>
                </>
              ) : (
                <>
                  <div className="price-now">{money(p.basePricePerNight)}</div>
                  <div className="price-for">per night, before deals</div>
                </>
              )}
            </div>
            {discounted && view && (
              <span className="save-pill">
                <TrendingDown /> Save {money(view.saving)}
              </span>
            )}
          </div>

          <div className="date-pair-wrap" ref={datesRef}>
            <div className={`date-pair date-pair-button${showDates ? " is-open" : ""}`}>
              <button type="button" onClick={() => setShowDates((v) => !v)} aria-expanded={showDates} aria-haspopup="dialog">
                <span>Check-in</span>
                <b>{weekdayDate(s.checkIn)}</b>
              </button>
              <button type="button" onClick={() => setShowDates((v) => !v)} aria-expanded={showDates} aria-haspopup="dialog">
                <span>Check-out</span>
                <b>{weekdayDate(s.checkOut)}</b>
              </button>
            </div>
            {showDates && (
              <div className="drp-popover drp-align-right" role="dialog" aria-label="Choose dates">
                <DateRangeCalendar checkIn={s.checkIn} checkOut={s.checkOut} onChange={(checkIn, checkOut) => update({ checkIn, checkOut })} onDone={closeDates} />
              </div>
            )}
          </div>
          <div className="date-pair">
            <label>
              Guests
              <select value={s.guests} onChange={(e) => update({ guests: Number(e.target.value), rooms: Math.min(s.rooms, Number(e.target.value)) })}>
                {Array.from({ length: Math.min(20, p.maxGuestsPerUnit * p.units) }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {plural(n, "guest")}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Rooms
              <select value={s.rooms} onChange={(e) => update({ rooms: Number(e.target.value) })}>
                {Array.from({ length: Math.min(10, p.units) }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {plural(n, "room")}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {q && (
            <div className="breakdown" style={{ marginTop: 18 }}>
              <button className="btn btn-subtle btn-sm" style={{ justifyContent: "space-between", paddingLeft: 0, paddingRight: 0 }} onClick={() => setShowNights((v) => !v)}>
                <span>
                  {plural(nights, "night")} × {plural(q.rooms, "room")}
                </span>
                <span className="row" style={{ gap: 4 }}>
                  {money(q.listTotal)} <ChevronDown size={14} style={{ transform: showNights ? "rotate(180deg)" : undefined }} />
                </span>
              </button>
              {showNights &&
                q.nights.map((n) => (
                  <div key={n.date} className="breakdown-row small muted">
                    <span>{weekdayDate(n.date)}</span>
                    <span>{money(n.price * q.rooms)}</span>
                  </div>
                ))}
              {discounted && view?.label && (
                <div className="breakdown-row saving">
                  <span>{view.label}</span>
                  <span>−{money(view.saving)}</span>
                </div>
              )}
              <div className="breakdown-row total">
                <span>Total</span>
                <span>{money(view?.pay ?? q.payTotal)}</span>
              </div>
            </div>
          )}

          {overBudget && (
            <p className="small muted" style={{ marginTop: 10 }}>
              That's above your budget of {money(s.budget)}. Hidden special deals in {p.city} may accept your price instead.{" "}
              <Link to={`/search${toQuery(searchQuery({ ...s, city: p.city }))}#special-deals`}>See them</Link>
            </p>
          )}

          {q && !q.available ? (
            <div className="alert alert-warning" style={{ marginTop: 16 }}>
              Not available for these dates or guests. Try other dates.
            </div>
          ) : (
            <button className={`btn btn-lg btn-block ${discounted ? "btn-success" : "btn-primary"}`} style={{ marginTop: 18 }} disabled={!hasDates && !q} onClick={reserve}>
              {o ? <Unlock /> : instant ? <Zap /> : <Building2 />} {discounted && view ? `Book at ${money(view.pay)}` : "Reserve"}
            </button>
          )}
          <p className="small muted" style={{ textAlign: "center", marginTop: 10 }}>
            You won't be charged yet. Pay at the property.
          </p>
        </aside>
      </div>

      {lightbox !== null && <Lightbox photos={p.photos} index={lightbox} onChange={setLightbox} onClose={() => setLightbox(null)} />}
    </div>
  );
}

function Fact({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="fact">
      {icon}
      <div>
        <b>{title}</b>
        <span>{text}</span>
      </div>
    </div>
  );
}

function Gallery({ photos, onOpen }: { photos: string[]; onOpen: (i: number) => void }) {
  const shown = photos.slice(0, 5);
  if (shown.length === 0) return null;
  return (
    <div className="gallery" style={shown.length < 3 ? { gridTemplateColumns: "1fr", gridTemplateRows: "440px" } : undefined}>
      {shown.map((url, i) => (
        <button key={url + i} onClick={() => onOpen(i)} aria-label={`Open photo ${i + 1}`}>
          <img src={sized(url, i === 0 ? 1400 : 700)} alt="" />
          {i === shown.length - 1 && photos.length > shown.length && (
            <span className="more">
              <Images size={20} /> +{photos.length - shown.length} photos
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function Lightbox({ photos, index, onChange, onClose }: { photos: string[]; index: number; onChange: (i: number) => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onChange((index + 1) % photos.length);
      if (e.key === "ArrowLeft") onChange((index - 1 + photos.length) % photos.length);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, photos.length, onChange, onClose]);
  return (
    <div className="lightbox" onClick={onClose}>
      <button onClick={(e) => (e.stopPropagation(), onChange((index - 1 + photos.length) % photos.length))} aria-label="Previous photo">
        <ChevronLeft />
      </button>
      <img src={sized(photos[index], 1800)} alt="" onClick={(e) => e.stopPropagation()} />
      <button onClick={(e) => (e.stopPropagation(), onChange((index + 1) % photos.length))} aria-label="Next photo">
        <ChevronRight />
      </button>
      <button className="close" onClick={onClose} aria-label="Close">
        <X />
      </button>
    </div>
  );
}
