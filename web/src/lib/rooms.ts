import type { PropertyDetail, RoomType } from "./types";

/** The room type id in a property or checkout URL (`?room=12`), if any. */
export function roomParam(params: URLSearchParams): number | null {
  const n = Number(params.get("room"));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * The room type a guest is looking at: the one in the URL, else the cheapest one free for their dates and party,
 * else the first. Undefined only for a listing without room types.
 */
export function pickRoom(p: PropertyDetail, wanted: number | null): RoomType | undefined {
  const byId = wanted !== null ? p.roomTypes.find((r) => r.id === wanted) : undefined;
  if (byId) return byId;
  const free = p.roomTypes.filter((r) => r.quote?.available);
  const pool = free.length ? free : p.roomTypes;
  return pool.reduce<RoomType | undefined>((best, r) => (!best || price(r) < price(best) ? r : best), undefined);
}

const price = (r: RoomType) => r.quote?.payTotal ?? r.basePricePerNight;

export function sleeps(r: Pick<RoomType, "maxGuests" | "bedrooms">): string {
  const guests = r.maxGuests === 1 ? "1 guest" : `${r.maxGuests} guests`;
  if (r.bedrooms <= 0) return `Sleeps ${guests}`;
  return `Sleeps ${guests} · ${r.bedrooms === 1 ? "1 bedroom" : `${r.bedrooms} bedrooms`}`;
}
