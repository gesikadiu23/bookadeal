import { offerStatusLabel, offerStatusTone, type Tone } from "../lib/format";
import type { BookingStatus, OfferStatus, PropertyStatus } from "../lib/types";
import { Badge } from "./ui";

export function OfferStatusBadge({ status }: { status: OfferStatus }) {
  return <Badge tone={offerStatusTone[status]}>{offerStatusLabel[status]}</Badge>;
}

const bookingTone: Record<BookingStatus, Tone> = { Confirmed: "success", Completed: "neutral", Cancelled: "danger" };
export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={bookingTone[status]}>{status}</Badge>;
}

const propertyTone: Record<PropertyStatus, Tone> = { Active: "success", PendingReview: "warning", Paused: "neutral", Suspended: "danger" };
const propertyLabel: Record<PropertyStatus, string> = { Active: "Live", PendingReview: "In review", Paused: "Paused", Suspended: "Suspended" };
export function PropertyStatusBadge({ status }: { status: PropertyStatus }) {
  return <Badge tone={propertyTone[status]}>{propertyLabel[status]}</Badge>;
}
