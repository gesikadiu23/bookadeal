// Shared by the five showcase designs (/design-1 … /design-5): live destinations and a real search, plus links
// into the real booking flow, so every design shows actual stays and prices.
import { useEffect, useMemo, useState } from "react";
import { api, toQuery } from "../lib/api";
import { addDays, nightsBetween, today } from "../lib/format";
import { sized } from "../lib/images";
import { searchQuery } from "../lib/search";
import type { Destination, PropertyCard, PropertyType, SearchResponse, SpecialDeal } from "../lib/types";

export interface ShowcaseSearch {
  city: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  /** Total for the whole stay, in EUR. */
  budget: number;
}

/** A stay a guest can book: at about their budget (list price) or an instant deal (their budget, pre-approved). */
export interface ShowcaseStay {
  id: number;
  name: string;
  type: PropertyType;
  typeLabel: string;
  city: string;
  area: string;
  stars: number;
  /** 0–10, 0 when there are no reviews yet. */
  rating: number;
  reviewCount: number;
  /** Photo URLs (Unsplash), already sized for a phone-wide image. Use `photo(url, width)` for other sizes. */
  photos: string[];
  facilities: string[];
  tags: string[];
  summary: string;
  roomTypeName: string;
  sleeps: number;
  /** true: an instant deal, the owner pre-approved the budget. false: the list price is about the budget. */
  instant: boolean;
  listTotal: number;
  /** What the guest pays for the whole stay. */
  payTotal: number;
  savings: number;
  /** "Super deal", "Great deal"… or null. */
  dealLabel: string | null;
  /** The real listing page for these dates, guests and budget. */
  href: string;
}

/** A hidden special deal: anonymous until the owner accepts. No name, photos or id, on purpose. */
export interface ShowcaseHidden {
  typeLabel: string;
  city: string;
  area: string;
  stars: number;
  rating: number;
  roomTypeName: string;
  /** The guest's budget, which goes to the owner as an offer. */
  offerTotal: number;
  /** The guest saves at least this much off the list price, rounded down to a multiple of 5. */
  savePercentAtLeast: number;
}

const typeLabels: Record<PropertyType, string> = {
  Hotel: "Hotel",
  Apartment: "Apartment",
  Villa: "Villa",
  GuestHouse: "Guesthouse",
  Hostel: "Hostel",
  Resort: "Resort",
};

/** Resize a stay's photo for where it's shown. */
export const photo = (url: string | undefined, width: number) => sized(url, width) ?? "";

export function euros(n: number): string {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
}

/** A Friday three weeks out, to Monday: a long weekend that's always in the future. */
function defaultDates() {
  let checkIn = addDays(today(), 21);
  while (new Date(checkIn + "T12:00:00").getDay() !== 5) checkIn = addDays(checkIn, 1);
  return { checkIn, checkOut: addDays(checkIn, 3) };
}

export function defaultShowcaseSearch(): ShowcaseSearch {
  return { city: "", ...defaultDates(), guests: 2, budget: 300 };
}

const query = (s: ShowcaseSearch, withBudget: boolean) =>
  searchQuery({ city: s.city, checkIn: s.checkIn, checkOut: s.checkOut, rooms: 1, guests: s.guests, budget: withBudget ? s.budget : null });

function toStay(c: PropertyCard, s: ShowcaseSearch, withBudget: boolean): ShowcaseStay {
  const q = toQuery({ ...query(s, withBudget), room: String(c.roomTypeId) });
  return {
    id: c.id,
    name: c.name,
    type: c.type,
    typeLabel: typeLabels[c.type],
    city: c.city,
    area: c.area,
    stars: c.stars,
    rating: c.rating,
    reviewCount: c.reviewCount,
    photos: c.photos.map((p) => photo(p, 900)),
    facilities: c.facilities,
    tags: c.tags,
    summary: c.summary,
    roomTypeName: c.roomTypeName,
    sleeps: c.maxGuestsPerUnit,
    instant: c.kind === "Instant",
    listTotal: c.listTotal,
    payTotal: c.payTotal,
    savings: c.savings,
    dealLabel: c.dealLabel,
    href: `/property/${c.id}${q}`,
  };
}

const toHidden = (d: SpecialDeal): ShowcaseHidden => ({
  typeLabel: typeLabels[d.type],
  city: d.city,
  area: d.area,
  stars: d.stars,
  rating: d.rating,
  roomTypeName: d.roomTypeName,
  offerTotal: d.offerTotal,
  savePercentAtLeast: d.savePercentAtLeast,
});

export interface Showcase {
  search: ShowcaseSearch;
  /** Change any part of the search; it runs again. */
  update: (patch: Partial<ShowcaseSearch>) => void;
  nights: number;
  /** Places with live stays, the busiest first. Each has a scenic cover photo and a gallery. */
  destinations: Destination[];
  /** Stays at the budget: within 5% of it (list price) and instant deals (the budget). Best first. */
  deals: ShowcaseStay[];
  /** Anonymous special deals the budget may unlock. */
  hidden: ShowcaseHidden[];
  /** Every stay in the place at list price for the dates, budget or not: for "more stays" sections. */
  browse: ShowcaseStay[];
  loading: boolean;
  error: string | undefined;
  /** The real search for this, in the real site (opens the "finding stays" screen, then results). */
  resultsHref: string;
}

/**
 * Live data for a showcase design. Starts in the busiest destination for a long weekend three weeks out,
 * 2 guests, €300; the design lets visitors change city, budget, guests or dates with `update`.
 */
export function useShowcase(initial?: Partial<ShowcaseSearch>): Showcase {
  const [search, setSearch] = useState<ShowcaseSearch>({ ...defaultShowcaseSearch(), ...initial });
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [withBudget, setWithBudget] = useState<SearchResponse>();
  const [all, setAll] = useState<SearchResponse>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    api
      .get<Destination[]>("/api/destinations")
      .then((list) => {
        setDestinations(list);
        setSearch((s) => (s.city ? s : { ...s, city: list[0]?.city ?? "" }));
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't load destinations."));
  }, []);

  const key = JSON.stringify(search);
  useEffect(() => {
    if (!search.city) return;
    let live = true;
    setLoading(true);
    setError(undefined);
    Promise.all([
      api.get<SearchResponse>("/api/search", query(search, true)),
      api.get<SearchResponse>("/api/search", query(search, false)),
    ])
      .then(([b, a]) => {
        if (!live) return;
        setWithBudget(b);
        setAll(a);
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Couldn't load stays."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return useMemo(() => {
    const deals = withBudget
      ? [...withBudget.instantDeals, ...withBudget.withinBudget]
          .sort((a, b) => b.rating - a.rating)
          .map((c) => toStay(c, search, true))
      : [];
    return {
      search,
      update: (patch) => setSearch((s) => ({ ...s, ...patch })),
      nights: nightsBetween(search.checkIn, search.checkOut),
      destinations,
      deals,
      hidden: (withBudget?.specialDeals ?? []).map(toHidden),
      browse: (all?.withinBudget ?? []).sort((a, b) => b.rating - a.rating).map((c) => toStay(c, search, false)),
      loading,
      error,
      resultsHref: `/search/finding${toQuery(query(search, true))}`,
    };
  }, [search, destinations, withBudget, all, loading, error]);
}

/** Budgets that make sense to offer as quick choices for a stay of this length. */
export function budgetChoices(nights: number): number[] {
  return [60, 90, 120, 160, 220].map((perNight) => perNight * Math.max(1, nights));
}
