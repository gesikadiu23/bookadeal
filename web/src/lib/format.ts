import type { BookingSource, OfferStatus, PropertyType } from "./types";

const eur0 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** €1,234 for whole amounts, €1,234.50 otherwise. */
export function money(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "–";
  return Number.isInteger(Math.round(value * 100) / 100) ? eur0.format(value) : eur2.format(value);
}

/** Parse "2026-12-17" as a local date (not UTC midnight). */
export function parseDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function today(): string {
  return isoDate(new Date());
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((parseDate(checkOut).getTime() - parseDate(checkIn).getTime()) / 86_400_000);
}

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const dayMonthYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const weekdayDayMonth = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

export function shortDate(iso: string): string {
  return dayMonth.format(parseDate(iso));
}
export function longDate(iso: string): string {
  return dayMonthYear.format(parseDate(iso));
}
/** Friday and Saturday nights, when a listing's weekend price applies (same rule as the API). */
export function isWeekendNight(iso: string): boolean {
  const day = parseDate(iso).getDay();
  return day === 5 || day === 6;
}

export function weekdayDate(iso: string): string {
  return weekdayDayMonth.format(parseDate(iso));
}

/** "17–20 Dec" or "30 Dec – 2 Jan". */
export function dateRange(checkIn: string, checkOut: string): string {
  const a = parseDate(checkIn);
  const b = parseDate(checkOut);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear())
    return `${a.getDate()}–${b.getDate()} ${dayMonth.format(b).split(" ")[1]}`;
  return `${dayMonth.format(a)} – ${dayMonth.format(b)}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "in 3 h", "in 25 min", "2 days ago" … */
export function relativeTime(isoDateTime: string): string {
  const diff = new Date(isoDateTime).getTime() - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60_000);
  const label =
    mins < 1 ? "now" : mins < 60 ? `${mins} min` : mins < 60 * 36 ? `${Math.round(mins / 60)} h` : `${Math.round(mins / 1440)} days`;
  if (label === "now") return "just now";
  return diff > 0 ? `in ${label}` : `${label} ago`;
}

export const propertyTypeLabel: Record<PropertyType, string> = {
  Hotel: "Hotel",
  Apartment: "Apartment",
  Villa: "Villa",
  GuestHouse: "Guesthouse",
  Hostel: "Hostel",
  Resort: "Resort",
};

export function ratingWord(score: number): string {
  if (score >= 9) return "Superb";
  if (score >= 8.5) return "Excellent";
  if (score >= 8) return "Very good";
  if (score >= 7) return "Good";
  return "Pleasant";
}

export const bookingSourceLabel: Record<BookingSource, string> = {
  ListPrice: "List price",
  InstantDeal: "Instant deal",
  AcceptedOffer: "Offer accepted",
  AcceptedCounter: "Counter-offer accepted",
};

/** How an offer's state reads to guests (hosts and admins see the same words). */
export const offerStatusLabel: Record<OfferStatus, string> = {
  Pending: "Offer sent",
  Accepted: "Accepted · unlocked",
  Declined: "Declined",
  Countered: "Counter-offer",
  CounterAccepted: "Counter taken · unlocked",
  CounterDeclined: "Counter declined",
  Expired: "Expired",
  Withdrawn: "Withdrawn",
  Superseded: "Booked elsewhere",
  Booked: "Booked",
};

export type Tone = "brand" | "success" | "warning" | "danger" | "neutral";

export const offerStatusTone: Record<OfferStatus, Tone> = {
  Pending: "warning",
  Accepted: "success",
  Declined: "danger",
  Countered: "brand",
  CounterAccepted: "success",
  CounterDeclined: "neutral",
  Expired: "neutral",
  Withdrawn: "neutral",
  Superseded: "neutral",
  Booked: "success",
};

/** Offers someone still has to act on: the owner (Pending) or the guest (Countered, unlocked prices). */
export const openOfferStatuses: OfferStatus[] = ["Pending", "Countered", "Accepted", "CounterAccepted"];
export const unlockedOfferStatuses: OfferStatus[] = ["Accepted", "CounterAccepted"];

/** Time left until a deadline: "4:32" under an hour, "52 min", "3 h", or "0:00" once passed. */
export function timeLeft(isoDateTime: string, now = Date.now()): string {
  const ms = Math.max(0, new Date(isoDateTime).getTime() - now);
  const totalSeconds = Math.floor(ms / 1000);
  if (totalSeconds < 600) return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
  const minutes = Math.round(totalSeconds / 60);
  return minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

export function percent(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}
