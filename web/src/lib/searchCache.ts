import { api, toQuery } from "./api";
import { searchQuery, type SearchState } from "./search";
import type { SearchResponse } from "./types";

/**
 * A search started early (on the "finding stays" screen) and handed to the results page, so the results are
 * there the moment it opens. Each prefetched search is used once; a reload of the results page searches again.
 */
const pending = new Map<string, Promise<SearchResponse>>();
const keyOf = (s: SearchState) => toQuery(searchQuery(s));

export function prefetchSearch(s: SearchState): Promise<SearchResponse> {
  const key = keyOf(s);
  const request = api.get<SearchResponse>("/api/search", searchQuery(s));
  pending.set(key, request);
  // Don't hand out stale results if nobody picks them up soon.
  setTimeout(() => pending.get(key) === request && pending.delete(key), 60_000);
  request.catch(() => pending.get(key) === request && pending.delete(key));
  return request;
}

export function takePrefetchedSearch(s: SearchState): Promise<SearchResponse> | undefined {
  const key = keyOf(s);
  const request = pending.get(key);
  pending.delete(key);
  return request;
}
