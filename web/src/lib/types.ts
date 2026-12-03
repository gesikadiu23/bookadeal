// Mirrors the API's DTOs (src/BookADeal.Api/Contracts/Dtos.cs). Dates are ISO strings: "2026-12-17".

export type UserRole = "Guest" | "Owner" | "Admin";
export type PropertyType = "Hotel" | "Apartment" | "Villa" | "GuestHouse" | "Hostel" | "Resort";
export type PropertyStatus = "PendingReview" | "Active" | "Paused" | "Suspended";
export type BookingStatus = "Confirmed" | "Cancelled" | "Completed";
export type BookingSource = "ListPrice" | "InstantDeal" | "AcceptedOffer" | "AcceptedCounter";
export type OfferStatus =
  | "Pending"
  | "Accepted"
  | "Declined"
  | "Countered"
  | "CounterAccepted"
  | "CounterDeclined"
  | "Expired"
  | "Withdrawn"
  | "Superseded"
  | "Booked";
export type ResultKind = "Standard" | "Instant";

export interface User {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
}
export interface AuthResponse {
  token: string;
  user: User;
}

export interface Meta {
  facilities: string[];
  tags: string[];
  types: PropertyType[];
  cities: string[];
  /** The most an owner may discount, set by the admin. */
  maxDiscountPercent: number;
  /** Minutes an owner has to answer an offer a search sent. */
  offerResponseMinutes: number;
  /** Minutes an accepted price stays bookable. */
  dealHoldMinutes: number;
}
export interface Destination {
  city: string;
  country: string;
  propertyCount: number;
  fromPrice: number;
  image: string | null;
  tags: string[];
  /** Cover photos of the city's listings, best rated first. */
  gallery: string[];
}

export interface PropertyCard {
  id: number;
  name: string;
  type: PropertyType;
  city: string;
  area: string;
  stars: number;
  rating: number;
  reviewCount: number;
  distanceKm: number;
  photos: string[];
  facilities: string[];
  tags: string[];
  summary: string;
  maxGuestsPerUnit: number;
  bedrooms: number;
  kind: ResultKind;
  listTotal: number;
  payTotal: number;
  savings: number;
  dealLabel: string | null;
}

/** Anonymous: no name, photos or id. `token` is what an offer is sent with. */
export interface SpecialDeal {
  token: string;
  type: PropertyType;
  city: string;
  area: string;
  stars: number;
  rating: number;
  reviewCount: number;
  distanceKm: number;
  facilities: string[];
  tags: string[];
  bedrooms: number;
  offerTotal: number;
  savePercentAtLeast: number;
}

export interface SearchResponse {
  city: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  guests: number;
  budget: number | null;
  withinBudget: PropertyCard[];
  instantDeals: PropertyCard[];
  specialDeals: SpecialDeal[];
  totalCount: number;
  maxListTotal: number;
}

export interface Night {
  date: string;
  price: number;
}
export interface Quote {
  available: boolean;
  nights: Night[];
  rooms: number;
  listTotal: number;
  payTotal: number;
  kind: ResultKind;
  savings: number;
  dealLabel: string | null;
}
export interface Review {
  id: number;
  guestName: string;
  score: number;
  comment: string;
  createdAt: string;
}
export interface PropertyDetail {
  id: number;
  name: string;
  type: PropertyType;
  description: string;
  city: string;
  country: string;
  area: string;
  address: string;
  distanceKm: number;
  stars: number;
  rating: number;
  reviewCount: number;
  units: number;
  maxGuestsPerUnit: number;
  bedrooms: number;
  basePricePerNight: number;
  photos: string[];
  facilities: string[];
  tags: string[];
  hostName: string;
  reviews: Review[];
  quote: Quote | null;
}

export interface PropertyRef {
  id: number;
  name: string;
  city: string;
  area: string;
  type: PropertyType;
  stars: number;
  photo: string | null;
}
export interface Booking {
  id: number;
  reference: string;
  property: PropertyRef;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  guests: number;
  listTotal: number;
  paidTotal: number;
  savings: number;
  source: BookingSource;
  status: BookingStatus;
  createdAt: string;
  canCancel: boolean;
  canReview: boolean;
  review: Review | null;
  /** Only for hosts and admins. */
  guestName: string | null;
  guestEmail: string | null;
  guestNote: string | null;
}

export interface AnonymousProperty {
  type: PropertyType;
  city: string;
  area: string;
  stars: number;
  rating: number;
}
export interface GuestOffer {
  id: number;
  batchId: string;
  status: OfferStatus;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  guests: number;
  amount: number;
  counterAmount: number | null;
  guestMessage: string | null;
  ownerMessage: string | null;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  bookingId: number | null;
  anonymous: AnonymousProperty;
  /** Revealed once the price is unlocked for the guest, or booked. */
  property: PropertyRef | null;
}
/**
 * An offer while it plays out on the results page. `property` is filled once the price is unlocked
 * (owner accepted, or guest took a counter) or booked. `payTotal` is the offer or the counter.
 */
export interface LiveOffer {
  id: number;
  status: OfferStatus;
  checkIn: string;
  checkOut: string;
  rooms: number;
  guests: number;
  listTotal: number;
  amount: number;
  counterAmount: number | null;
  payTotal: number;
  expiresAt: string;
  /** Set when the owner answered (accept, decline, counter). */
  respondedAt: string | null;
  ownerMessage: string | null;
  bookingId: number | null;
  anonymous: AnonymousProperty;
  property: PropertyCard | null;
}
export interface AutoOffersResponse {
  batchId: string;
  items: { token: string; offer: LiveOffer }[];
}

export interface OwnerOffer {
  id: number;
  status: OfferStatus;
  property: PropertyRef;
  guestName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  guests: number;
  listTotal: number;
  amount: number;
  discountPercent: number;
  counterAmount: number | null;
  guestMessage: string | null;
  ownerMessage: string | null;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  bookingId: number | null;
}

export interface PropertyInput {
  name: string;
  type: PropertyType;
  description: string;
  city: string;
  area: string;
  address: string;
  distanceFromCenterKm: number;
  stars: number;
  units: number;
  maxGuestsPerUnit: number;
  bedrooms: number;
  basePricePerNight: number;
  autoAcceptDiscountPercent: number;
  manualApprovalDiscountPercent: number;
  photos: string[];
  facilities: string[];
  tags: string[];
}
export interface OwnerProperty extends PropertyInput {
  id: number;
  status: PropertyStatus;
  rating: number;
  reviewCount: number;
  upcomingBookings: number;
  pendingOffers: number;
  createdAt: string;
}
export interface CalendarDay {
  date: string;
  price: number;
  isOverride: boolean;
  closed: boolean;
  bookedRooms: number;
  units: number;
}
export interface CalendarUpdate {
  from: string;
  to: string;
  price: number | null;
  resetPrice: boolean;
  closed: boolean | null;
}
export interface OwnerSummary {
  listings: number;
  activeListings: number;
  pendingOffers: number;
  upcomingBookings: number;
  revenueThisMonth: number;
  revenueTotal: number;
  averageDiscountPercent: number;
  offersAcceptedPercent: number;
  nextArrivals: Booking[];
  latestOffers: OwnerOffer[];
}

export interface DailyPoint {
  date: string;
  bookings: number;
  revenue: number;
}
export interface AdminStats {
  users: number;
  guests: number;
  owners: number;
  properties: number;
  activeProperties: number;
  pendingReview: number;
  bookings: number;
  grossBookingValue: number;
  commission: number;
  averageDiscountPercent: number;
  offersTotal: number;
  offersOpen: number;
  offersAcceptedPercent: number;
  bookingsBySource: Record<BookingSource, number>;
  last30Days: DailyPoint[];
}
export interface AdminUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  isSuspended: boolean;
  createdAt: string;
  properties: number;
  bookings: number;
}
export interface AdminProperty {
  id: number;
  name: string;
  type: PropertyType;
  status: PropertyStatus;
  city: string;
  area: string;
  ownerName: string;
  ownerEmail: string;
  stars: number;
  rating: number;
  basePricePerNight: number;
  autoAcceptDiscountPercent: number;
  manualApprovalDiscountPercent: number;
  photo: string | null;
  createdAt: string;
  bookings: number;
}
export interface PlatformSettings {
  commissionPercent: number;
  offerResponseMinutes: number;
  dealHoldMinutes: number;
  maxDiscountPercent: number;
}
