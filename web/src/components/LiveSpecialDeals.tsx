import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { ArrowRight, CheckCircle2, Clock, EyeOff, Lock, LogIn, MapPin, MessageSquareQuote, Send, Sparkles, Unlock, XCircle } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { api, toQuery } from "../lib/api";
import { money, plural, propertyTypeLabel, timeLeft, unlockedOfferStatuses } from "../lib/format";
import { anonymousImage, sized } from "../lib/images";
import { searchQuery, type SearchState } from "../lib/search";
import type { AutoOffersResponse, LiveOffer, Meta, SpecialDeal } from "../lib/types";
import { useNow, usePolling } from "../lib/useNow";
import { FacilityIcon } from "./icons";
import { ErrorNote, Rating, Stars, useToast } from "./ui";

/** Order on screen: what the guest can act on first. */
const rank: Record<string, number> = { Accepted: 0, CounterAccepted: 0, Countered: 1, Pending: 2, Booked: 3 };

export function offerLinks(offer: LiveOffer, s: Pick<SearchState, "checkIn" | "checkOut" | "rooms" | "guests">) {
  const q = toQuery({ ...searchQuery({ checkIn: s.checkIn, checkOut: s.checkOut, rooms: s.rooms, guests: s.guests }), offer: String(offer.id) });
  const id = offer.property?.id;
  return { property: id ? `/property/${id}${q}` : undefined, book: id ? `/book/${id}${q}` : undefined };
}

/**
 * The hidden special deals of a search. For a signed-in guest, the search itself sends their budget to every one of
 * these owners; this shows each answer as it comes in: waiting (with the owner's countdown), countered, unlocked
 * (now showing the real property, bookable for a while), or closed.
 */
export function LiveSpecialDeals({
  deals,
  search,
  budget,
  nights,
  meta,
}: {
  deals: SpecialDeal[];
  search: SearchState;
  budget: number;
  nights: number;
  meta: Meta | undefined;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const toast = useToast();
  const [offers, setOffers] = useState<Record<string, LiveOffer>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const responseMinutes = meta?.offerResponseMinutes ?? 5;
  const tokens = useMemo(() => deals.map((d) => d.token), [deals]);
  const seen = useRef<Record<number, string>>({});

  // The search sends the offers (signed-in guests only). The server ignores owners who already have this offer.
  useEffect(() => {
    if (!user || tokens.length === 0) return;
    let cancelled = false;
    setSending(true);
    setError(undefined);
    api
      .post<AutoOffersResponse>("/api/offers/auto", { tokens })
      .then((r) => {
        if (cancelled) return;
        setOffers(Object.fromEntries(r.items.map((i) => [i.token, i.offer])));
        r.items.forEach((i) => (seen.current[i.offer.id] = i.offer.status));
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setSending(false));
    return () => {
      cancelled = true;
    };
  }, [user, tokens]);

  const list = Object.values(offers);
  const waiting = list.some((o) => o.status === "Pending");
  const ticking = list.some((o) => o.status === "Pending" || o.status === "Countered" || unlockedOfferStatuses.includes(o.status));
  const now = useNow(1000, ticking);

  // While owners are answering, check for news every few seconds.
  const refresh = useCallback(async () => {
    const ids = Object.values(offers).map((o) => o.id);
    if (ids.length === 0) return;
    try {
      const fresh = await api.get<LiveOffer[]>("/api/offers/live", { ids: ids.join(",") });
      const byId = new Map(fresh.map((o) => [o.id, o]));
      for (const o of fresh) {
        const before = seen.current[o.id];
        if (before === "Pending" && o.status !== "Pending") {
          if (o.status === "Accepted") toast(`An owner said yes! ${o.property?.name ?? "A stay"} is unlocked for you at ${money(o.payTotal)}.`);
          else if (o.status === "Countered") toast(`An owner suggests ${money(o.counterAmount)} instead.`, "info");
        }
        seen.current[o.id] = o.status;
      }
      setOffers((prev) => Object.fromEntries(Object.entries(prev).map(([t, o]) => [t, byId.get(o.id) ?? o])));
    } catch {
      /* try again on the next tick */
    }
  }, [offers, toast]);
  usePolling(refresh, 4000, waiting);

  const replace = (o: LiveOffer) => setOffers((prev) => Object.fromEntries(Object.entries(prev).map(([t, x]) => [t, x.id === o.id ? o : x])));

  const counts = {
    unlocked: list.filter((o) => unlockedOfferStatuses.includes(o.status)).length,
    countered: list.filter((o) => o.status === "Countered").length,
    waiting: list.filter((o) => o.status === "Pending").length,
  };
  const lastDeadline = list
    .filter((o) => o.status === "Pending")
    .map((o) => o.expiresAt)
    .sort()
    .at(-1);

  const ordered = [...deals].sort((a, b) => (rank[offers[a.token]?.status ?? "Pending"] ?? 4) - (rank[offers[b.token]?.status ?? "Pending"] ?? 4));
  const signIn = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;

  return (
    <section className="special-section" id="special-deals">
      <div className="special-head">
        <div className="spacer">
          <span className="eyebrow">Special deals</span>
          <h2 style={{ marginTop: 6 }}>
            {plural(deals.length, "owner")} may accept {money(budget)}
          </h2>
          <p>
            These stays are listed above your budget. {user ? "We've sent" : "Signed in, we send"} your {money(budget)} to each owner
            automatically; they have {responseMinutes} minutes to say yes. A yes unlocks the stay (name, photos and your price) for{" "}
            {meta?.dealHoldMinutes ?? 60} minutes so you can book it.
          </p>
        </div>
      </div>

      {!user ? (
        <div className="offer-bar" style={{ position: "static", marginTop: 0, marginBottom: 16 }}>
          <Send size={22} color="var(--brand-120)" />
          <div className="spacer">
            <b>Sign in and we'll send your offer to {plural(deals.length, "owner")}</b>
            <p>Nothing to pay, nothing booked until you choose. Owners answer within {responseMinutes} minutes.</p>
          </div>
          <Link to={signIn} className="btn btn-primary btn-lg">
            <LogIn /> Sign in
          </Link>
        </div>
      ) : (
        <div className="offer-status-bar">
          <span className={`pulse${counts.waiting ? "" : " idle"}`} aria-hidden />
          <div className="spacer">
            <b>
              {sending && list.length === 0
                ? `Sending ${money(budget)} to ${plural(deals.length, "owner")}…`
                : `Your ${money(budget)} offer went to ${plural(list.length, "owner")}`}
            </b>
            <p>
              {[
                counts.unlocked && `${counts.unlocked} unlocked`,
                counts.countered && `${plural(counts.countered, "counter-offer")}`,
                counts.waiting && `${counts.waiting} waiting${lastDeadline ? ` · ${timeLeft(lastDeadline, now)} left` : ""}`,
              ]
                .filter(Boolean)
                .join(" · ") || "All owners have answered."}
            </p>
          </div>
          <Link to="/offers" className="btn btn-sm btn-subtle" style={{ color: "#fff" }}>
            My offers <ArrowRight />
          </Link>
        </div>
      )}

      <ErrorNote message={error} />

      {ordered.map((d) => {
        const offer = offers[d.token];
        return offer?.property ? (
          <UnlockedCard key={d.token} offer={offer} search={search} nights={nights} now={now} />
        ) : (
          <HiddenCard key={d.token} d={d} offer={offer} signedIn={!!user} sending={sending} nights={nights} guests={search.guests} now={now} windowMs={responseMinutes * 60_000} onChange={replace} />
        );
      })}
    </section>
  );
}

function HiddenCard({
  d,
  offer,
  signedIn,
  sending,
  nights,
  guests,
  now,
  windowMs,
  onChange,
}: {
  d: SpecialDeal;
  offer: LiveOffer | undefined;
  signedIn: boolean;
  sending: boolean;
  nights: number;
  guests: number;
  now: number;
  windowMs: number;
  onChange: (o: LiveOffer) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const closed = offer && !["Pending", "Countered"].includes(offer.status);

  const act = async (path: "take-counter" | "decline-counter") => {
    if (!offer) return;
    setBusy(true);
    setError(undefined);
    try {
      onChange(await api.post<LiveOffer>(`/api/offers/${offer.id}/${path}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`special${closed ? " unselected" : ""}`}>
      <div className="special-media">
        <img src={anonymousImage(d.type)} alt="" loading="lazy" />
        <div className="lock">
          <Lock />
          Name and photos revealed
          <br />
          when the owner accepts
        </div>
      </div>
      <div className="special-body">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="spacer">
            <div className="result-title">
              <h3>
                {d.stars > 0 ? `${d.stars}-star ` : ""}
                {propertyTypeLabel[d.type].toLowerCase()} in {d.area}
              </h3>
              <Stars count={d.stars} />
            </div>
            <div className="result-loc">
              <MapPin /> {d.area}, {d.city} · {d.distanceKm} km from centre
            </div>
            {d.roomTypeName && <div className="small muted" style={{ marginTop: 2 }}>{d.roomTypeName}</div>}
          </div>
          <Rating score={d.rating} reviews={d.reviewCount} />
        </div>
        <div className="result-chips">
          {d.facilities.slice(0, 5).map((f) => (
            <span key={f} className="chip">
              <FacilityIcon name={f} /> {f}
            </span>
          ))}
        </div>
        {offer?.status === "Countered" && (
          <div className="counter-box" style={{ marginTop: 8 }}>
            <div>
              <div className="small muted">Owner suggests</div>
              <div className="price-now" style={{ fontSize: 22 }}>
                {money(offer.counterAmount)}
              </div>
              <div className="small muted">you offered {money(offer.amount)}</div>
            </div>
            {offer.ownerMessage && (
              <p className="quote">
                <MessageSquareQuote size={14} style={{ verticalAlign: -2, marginRight: 4 }} />“{offer.ownerMessage}”
              </p>
            )}
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-sm" disabled={busy} onClick={() => act("decline-counter")}>
                No thanks
              </button>
              <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => act("take-counter")}>
                <Unlock /> Take {money(offer.counterAmount)}
              </button>
            </div>
          </div>
        )}
        {error && <div className="small" style={{ color: "var(--danger)" }}>{error}</div>}
      </div>
      <div className="special-price">
        <OfferState offer={offer} signedIn={signedIn} sending={sending} now={now} windowMs={windowMs} />
        <div>
          {d.savePercentAtLeast > 0 && (
            <span className="badge badge-brand">
              <Sparkles /> {d.savePercentAtLeast}%+ below list
            </span>
          )}
          <div className="price-now" style={{ marginTop: 6 }}>
            {money(d.offerTotal)}
          </div>
          <div className="price-for">
            your offer · {plural(nights, "night")}, {plural(guests, "guest")}
          </div>
        </div>
      </div>
    </article>
  );
}

function OfferState({ offer, signedIn, sending, now, windowMs }: { offer: LiveOffer | undefined; signedIn: boolean; sending: boolean; now: number; windowMs: number }) {
  if (!signedIn)
    return (
      <span className="badge badge-neutral">
        <EyeOff /> Hidden
      </span>
    );
  if (!offer)
    return (
      <span className="badge badge-neutral">
        <Send /> {sending ? "Sending…" : "Not sent"}
      </span>
    );
  switch (offer.status) {
    case "Pending": {
      const left = Math.max(0, new Date(offer.expiresAt).getTime() - now);
      return (
        <div style={{ width: "100%" }}>
          <span className="badge badge-warning">
            <Send /> Offer sent · {timeLeft(offer.expiresAt, now)}
          </span>
          <div className="deadline" aria-hidden>
            <span style={{ width: `${Math.min(100, (left / windowMs) * 100)}%` }} />
          </div>
        </div>
      );
    }
    case "Countered":
      return (
        <span className="badge badge-brand">
          <Clock /> Counter · {timeLeft(offer.expiresAt, now)} left
        </span>
      );
    case "Declined":
      return (
        <span className="badge badge-danger">
          <XCircle /> Declined
        </span>
      );
    case "Expired":
      return (
        <span className="badge badge-neutral">
          <Clock /> {offer.respondedAt ? "Price expired" : "No answer in time"}
        </span>
      );
    default:
      return <span className="badge badge-neutral">Closed</span>;
  }
}

function UnlockedCard({ offer, search, nights, now }: { offer: LiveOffer; search: SearchState; nights: number; now: number }) {
  const p = offer.property!;
  const links = offerLinks(offer, search);
  const booked = offer.status === "Booked";
  const expired = !booked && !unlockedOfferStatuses.includes(offer.status);
  return (
    <article className={`result is-unlocked${expired ? " unselected" : ""}`} style={{ marginTop: 12 }}>
      <Link to={links.property!} className="result-media" aria-label={p.name}>
        <img src={sized(p.photos[0], 600)} alt="" loading="lazy" />
        <span className="badge badge-success">
          <Unlock /> {offer.counterAmount ? "Counter taken" : "Owner accepted"}
        </span>
      </Link>
      <div className="result-body">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="spacer" style={{ minWidth: 0 }}>
            <div className="result-title">
              <h3>
                <Link to={links.property!}>{p.name}</Link>
              </h3>
              <Stars count={p.stars} />
            </div>
            <div className="result-loc">
              <MapPin /> {p.area}, {p.city} · {p.distanceKm} km from centre
            </div>
          </div>
          <Rating score={p.rating} reviews={p.reviewCount} />
        </div>
        <p className="result-summary">{p.summary}</p>
        <div className="result-chips">
          {p.facilities.slice(0, 4).map((f) => (
            <span key={f} className="chip">
              <FacilityIcon name={f} /> {f}
            </span>
          ))}
        </div>
      </div>
      <div className="result-price">
        {booked ? (
          <span className="badge badge-success">
            <CheckCircle2 /> Booked
          </span>
        ) : expired ? (
          <span className="badge badge-neutral">
            <Clock /> Price expired
          </span>
        ) : (
          <span className="badge badge-success">
            <Clock /> Held for you · {timeLeft(offer.expiresAt, now)}
          </span>
        )}
        <div>
          <div className="price-was">{money(offer.listTotal)}</div>
          <div className="price-now">{money(offer.payTotal)}</div>
          <div className="price-for">
            {plural(nights, "night")}, {plural(search.guests, "guest")}
          </div>
        </div>
        {booked && offer.bookingId ? (
          <Link to={`/bookings/${offer.bookingId}`} className="btn">
            View booking
          </Link>
        ) : (
          !expired && (
            <Link to={links.book!} className="btn btn-success">
              Book at {money(offer.payTotal)} <ArrowRight />
            </Link>
          )
        )}
      </div>
    </article>
  );
}
