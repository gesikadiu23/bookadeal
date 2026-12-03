import { addDays, today } from "./format";

/** Everything a search carries from page to page. Lives in the URL so results can be shared and reloaded. */
export interface SearchState {
  city: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  guests: number;
  /** Total for the whole stay, all rooms. */
  budget: number | null;
  tags: string[];
  stars: number[];
  types: string[];
  facilities: string[];
  maxDistanceKm: number | null;
  sort: string;
  /** A map area, "west,south,east,north". When set it replaces the city. */
  bbox: string | null;
}

export function defaultSearch(): SearchState {
  // The coming weekend: next Friday to Sunday.
  const toFriday = (5 - new Date().getDay() + 7) % 7 || 7;
  const checkIn = addDays(today(), toFriday);
  return {
    city: "",
    checkIn,
    checkOut: addDays(checkIn, 2),
    rooms: 1,
    guests: 2,
    budget: null,
    tags: [],
    stars: [],
    types: [],
    facilities: [],
    maxDistanceKm: null,
    sort: "recommended",
    bbox: null,
  };
}

const list = (v: string | null) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);
const num = (v: string | null) => (v !== null && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : null);

export function readSearch(params: URLSearchParams): SearchState {
  const d = defaultSearch();
  return {
    city: params.get("city") ?? d.city,
    checkIn: params.get("checkIn") ?? d.checkIn,
    checkOut: params.get("checkOut") ?? d.checkOut,
    rooms: num(params.get("rooms")) ?? d.rooms,
    guests: num(params.get("guests")) ?? d.guests,
    budget: num(params.get("budget")),
    tags: list(params.get("tags")),
    stars: list(params.get("stars")).map(Number).filter((n) => !Number.isNaN(n)),
    types: list(params.get("types")),
    facilities: list(params.get("facilities")),
    maxDistanceKm: num(params.get("maxDistanceKm")),
    sort: params.get("sort") ?? d.sort,
    bbox: params.get("bbox") || null,
  };
}

export function searchQuery(s: Partial<SearchState>): Record<string, string | number | null | string[]> {
  return {
    city: s.city || null,
    checkIn: s.checkIn ?? null,
    checkOut: s.checkOut ?? null,
    rooms: s.rooms ?? null,
    guests: s.guests ?? null,
    budget: s.budget ?? null,
    tags: s.tags ?? [],
    stars: (s.stars ?? []).map(String),
    types: s.types ?? [],
    facilities: s.facilities ?? [],
    maxDistanceKm: s.maxDistanceKm ?? null,
    sort: s.sort && s.sort !== "recommended" ? s.sort : null,
    bbox: s.bbox ?? null,
  };
}

// ---------- Recent searches (this browser only) ----------
const RECENT_KEY = "bookadeal.recent";

export interface RecentSearch {
  city: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  budget: number | null;
  at: number;
}

export function recentSearches(): RecentSearch[] {
  try {
    const items = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as RecentSearch[];
    return items.filter((r) => r.checkIn >= today());
  } catch {
    return [];
  }
}

export function rememberSearch(s: SearchState) {
  if (!s.city) return;
  const entry: RecentSearch = {
    city: s.city,
    checkIn: s.checkIn,
    checkOut: s.checkOut,
    guests: s.guests,
    rooms: s.rooms,
    budget: s.budget,
    at: Date.now(),
  };
  const rest = recentSearches().filter((r) => !(r.city === s.city && r.checkIn === s.checkIn && r.checkOut === s.checkOut));
  localStorage.setItem(RECENT_KEY, JSON.stringify([entry, ...rest].slice(0, 8)));
}
