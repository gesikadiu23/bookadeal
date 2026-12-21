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
  /** The middle of each city's map pins, for centring maps. */
  cityCenters: CityPoint[];
}
export interface CityPoint {
  city: string;
  latitude: number;
  longitude: number;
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
  /** Null for listings that were never pinned on the map. */
  latitude: number | null;
  longitude: number | null;
  /** The room type this card is for: the cheapest within 5% of the budget, else the best one the budget gets instantly. */
  roomTypeId: number;
  roomTypeName: string;
  /** How many kinds of room the listing has. */
  roomTypeCount: number;
  /** Fewest units of that room type left on any night of the stay. */
  unitsLeft: number;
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
  /** Rounded to about a kilometre, so the map shows the area but not the building. */
  approxLatitude: number | null;
  approxLongitude: number | null;
  roomTypeName: string;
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
  /** Fewest units left on any night of the stay. */
  unitsLeft: number;
}
/** One kind of room in a listing. Guests book a number of identical units of one room type. */
export interface RoomType {
  id: number;
  name: string;
  description: string;
  units: number;
  maxGuests: number;
  bedrooms: number;
  basePricePerNight: number;
  /** Friday and Saturday nights, when the host charges differently then. */
  weekendPricePerNight: number | null;
  /** For the dates asked about. */
  quote: Quote | null;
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
  /** Lowest weekday price of its room types. */
  fromPrice: number;
  latitude: number | null;
  longitude: number | null;
  photos: string[];
  facilities: string[];
  tags: string[];
  hostName: string;
  reviews: Review[];
  roomTypes: RoomType[];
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
  roomTypeName: string;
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
  roomTypeName: string;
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
  roomTypeName: string;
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
  autoAcceptDiscountPercent: number;
  manualApprovalDiscountPercent: number;
  photos: string[];
  facilities: string[];
  tags: string[];
  /** The map pin. Required when saving; older listings may not have one yet. */
  latitude: number | null;
  longitude: number | null;
  /** At least one. Ones sent with an id are updated, new ones have id null, and ones left out are removed. */
  roomTypes: RoomTypeInput[];
}
export interface RoomTypeInput {
  id: number | null;
  name: string;
  description: string;
  units: number;
  maxGuests: number;
  bedrooms: number;
  basePricePerNight: number;
  /** Friday and Saturday nights, or null for the same price every night. */
  weekendPricePerNight: number | null;
}
export interface OwnerProperty extends Omit<PropertyInput, "roomTypes"> {
  roomTypes: RoomType[];
  /** Lowest weekday price of its room types. */
  fromPrice: number;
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
  roomTypeId: number;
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
  fromPrice: number;
  roomTypeCount: number;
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
