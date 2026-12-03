import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
import { isWeekendNight, longDate, money, nightsBetween, plural, propertyTypeLabel, ratingWord, timeLeft, unlockedOfferStatuses, weekdayDate } from "../lib/format";
import { sized } from "../lib/images";
import { pickRoom, roomParam, sleeps } from "../lib/rooms";
import { readSearch, searchQuery } from "../lib/search";
import type { LiveOffer, PropertyDetail, RoomType } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import { useNow } from "../lib/useNow";

const PropertyMap = lazy(() => import("../components/maps/PropertyMap").then((m) => ({ default: m.PropertyMap })));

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

  const wantedRoom = roomParam(params);
  const roomQuery = (roomId: number | null) => ({ room: roomId !== null ? String(roomId) : null, offer: offerId });
  // A different party size can rule a room type out, so the room is picked again for it.
  const update = (patch: Partial<typeof s>) => {
    const keepRoom = patch.guests === undefined && patch.rooms === undefined;
    setParams(new URLSearchParams(toQuery({ ...searchQuery({ ...s, ...patch }), ...roomQuery(keepRoom ? wantedRoom : null) }).slice(1)), {
      replace: true,
    });
  };
  const chooseRoom = (roomId: number) =>
    setParams(new URLSearchParams(toQuery({ ...searchQuery(s), ...roomQuery(roomId) }).slice(1)), { replace: true });

  if (detail.loading && !detail.data) return <Loading />;
  if (detail.error && !detail.data)
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        <ErrorNote message={detail.error} onRetry={detail.reload} />
      </div>
    );
  const p = detail.data!;
  const nights = nightsBetween(s.checkIn, s.checkOut);
  // Opened from an unlocked special deal: the owner's yes (or the counter the guest took) sets the price.
  const o =
    offer.data && unlockedOfferStatuses.includes(offer.data.status) && offer.data.property?.id === p.id && new Date(offer.data.expiresAt).getTime() > now
      ? offer.data
      : null;
  // An unlocked offer is for one room type; otherwise the guest picks (the cheapest free one to start with).
  const room = pickRoom(p, o?.property?.roomTypeId ?? wantedRoom);
  const q = room?.quote ?? null;
  const several = p.roomTypes.length > 1;
  const instant = !o && q?.kind === "Instant";
  const view = o
    ? { list: o.listTotal, pay: o.payTotal, saving: o.listTotal - o.payTotal, label: o.counterAmount ? "Counter-offer you took" : "Your accepted offer" }
    : q
      ? { list: q.listTotal, pay: q.payTotal, saving: q.savings, label: instant ? "Instant deal" : null }
      : null;
  const discounted = !!o || instant;
  const overBudget = !!q && !o && s.budget !== null && !instant && q.payTotal > s.budget;
  const reserve = () =>
    navigate(`/book/${p.id}${toQuery({ ...searchQuery({ ...s }), room: room ? String(room.id) : null, offer: o ? String(o.id) : null })}`);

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
            {several ? (
              <Fact icon={<DoorOpen />} title={plural(p.roomTypes.length, "room type")} text={`from ${money(p.fromPrice)} a night`} />
            ) : room ? (
              <>
                <Fact icon={<Users />} title={`Sleeps ${room.maxGuests}`} text={`per ${room.name.toLowerCase()}`} />
                <Fact icon={<BedDouble />} title={plural(room.bedrooms, "bedroom")} text={p.type === "Hotel" || p.type === "Hostel" ? "per room" : "in the unit"} />
              </>
            ) : null}
            {several && <Fact icon={<Users />} title={`Up to ${Math.max(...p.roomTypes.map((r) => r.maxGuests))} guests`} text="in one room or unit" />}
            <Fact icon={<UserRound />} title={`Hosted by ${p.hostName}`} text="replies to offers within a day" />
          </div>

          {p.roomTypes.length > 0 && (
            <section style={{ marginBottom: 28 }}>
              <h3 style={{ marginBottom: 4 }}>{several ? "Choose your room" : "Your room"}</h3>
              <p className="muted small" style={{ marginBottom: 12 }}>
                {hasDates
                  ? `Prices for ${plural(nights, "night")}, ${plural(s.guests, "guest")}${s.rooms > 1 ? ` in ${s.rooms} rooms` : ""}.`
                  : "Pick your dates to see prices for your stay."}
              </p>
              <div className="room-list">
                {p.roomTypes.map((r) => (
                  <RoomRow key={r.id} r={r} selected={r.id === room?.id} locked={!!o} onSelect={() => chooseRoom(r.id)} rooms={s.rooms} />
                ))}
              </div>
            </section>
          )}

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

          {p.latitude !== null && p.longitude !== null && (
            <>
              <hr className="divider" style={{ margin: "28px 0" }} />
              <section>
                <h3 style={{ marginBottom: 4 }}>Where you'll stay</h3>
                <p className="muted small" style={{ marginBottom: 12 }}>
                  {p.area ? `${p.area}, ${p.city}` : p.city} · {p.distanceKm} km from the centre
                </p>
                <Suspense fallback={<div className="map-box map-property skeleton" />}>
                  <PropertyMap latitude={p.latitude} longitude={p.longitude} name={p.name} />
                </Suspense>
              </section>
            </>
          )}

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
          {room && several && (
            <div className="book-room">
              <span className="small muted">{o ? "Your unlocked room" : "Selected room"}</span>
              <b>{room.name}</b>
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
                  <div className="price-now">{money(room?.basePricePerNight ?? p.fromPrice)}</div>
                  <div className="price-for">per night, before deals</div>
                  {room && room.weekendPricePerNight !== null && room.weekendPricePerNight !== room.basePricePerNight && (
                    <div className="price-for">{money(room.weekendPricePerNight)} on Friday and Saturday nights</div>
                  )}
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
                {Array.from({ length: Math.max(s.guests, Math.min(20, (room?.maxGuests ?? 2) * (room?.units ?? 1))) }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {plural(n, "guest")}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Rooms
              <select value={s.rooms} onChange={(e) => update({ rooms: Number(e.target.value) })}>
                {Array.from({ length: Math.max(s.rooms, Math.min(10, room?.units ?? 1)) }, (_, i) => i + 1).map((n) => (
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
                    <span>
                      {weekdayDate(n.date)}
                      {isWeekendNight(n.date) && room?.weekendPricePerNight != null && n.price === room.weekendPricePerNight && " · weekend"}
                    </span>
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
              {several
                ? `The ${room?.name.toLowerCase() ?? "room"} isn't available for these dates or guests. Try another room or other dates.`
                : "Not available for these dates or guests. Try other dates."}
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

/** One room type in the list: what it is, who fits, and the price for the stay when there are dates. */
function RoomRow({ r, selected, locked, onSelect, rooms }: { r: RoomType; selected: boolean; locked: boolean; onSelect: () => void; rooms: number }) {
  const q = r.quote;
  const unavailable = !!q && !q.available;
  return (
    <div className={`room-row${selected ? " is-selected" : ""}${unavailable ? " is-unavailable" : ""}`}>
      <div className="room-row-main">
        <b>{r.name}</b>
        <span className="small muted">
          {sleeps(r)}
          {r.units > 1 && ` · ${r.units} of this kind`}
        </span>
        {r.description && <span className="small">{r.description}</span>}
      </div>
      <div className="room-row-price">
        {q ? (
          unavailable ? (
            <span className="small muted">Not available</span>
          ) : (
            <>
              {q.kind === "Instant" && <span className="price-was small">{money(q.listTotal)}</span>}
              <b>{money(q.payTotal)}</b>
              <span className="small muted">
                {rooms > 1 ? `for ${rooms} rooms` : "total"}
                {q.unitsLeft > 0 && q.unitsLeft <= 2 && q.unitsLeft < r.units && <span className="room-left"> · only {q.unitsLeft} left</span>}
              </span>
              {q.kind === "Instant" && (
                <span className="small" style={{ color: "var(--success)", fontWeight: 600 }}>
                  <Zap size={12} style={{ verticalAlign: -1 }} /> Instant deal
                </span>
              )}
            </>
          )
        ) : (
          <>
            <b>{money(r.basePricePerNight)}</b>
            <span className="small muted">per night</span>
          </>
        )}
      </div>
      <button
        type="button"
        className={`btn btn-sm ${selected ? "btn-primary" : ""}`}
        onClick={onSelect}
        disabled={locked && !selected}
        aria-pressed={selected}
      >
        {selected ? "Selected" : "Select"}
      </button>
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
