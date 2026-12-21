import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "../styles/map.css";
import { useEffect, useState, type RefObject } from "react";

/**
 * OpenStreetMap's own tiles: free for light use, with the attribution below.
 * Before heavy traffic, switch this to a paid tile service (MapTiler, Stadia, Mapbox…): it's the only line to change.
 */
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

/** All of Albania, for maps that have nothing more specific to show. */
export const ALBANIA = L.latLngBounds([39.64, 19.28], [42.66, 21.06]);

export type LatLngTuple = [number, number];

export type InitialView = { bounds: L.LatLngBoundsExpression; maxZoom?: number } | { center: LatLngTuple; zoom: number };

/** Moves we make ourselves (fitting results, following a pin) shouldn't count as the guest moving the map. */
const quiet = new WeakMap<L.Map, number>();

export function quietly(map: L.Map, move: () => void) {
  quiet.set(map, (quiet.get(map) ?? 0) + 1);
  try {
    move();
  } finally {
    quiet.set(map, (quiet.get(map) ?? 1) - 1);
  }
}

/** Calls back when the person pans or zooms the map, but not for our own non-animated moves. */
export function onUserMove(map: L.Map, callback: () => void): () => void {
  const handler = () => {
    if (!quiet.get(map)) callback();
  };
  map.on("moveend", handler);
  return () => {
    map.off("moveend", handler);
  };
}

export function applyView(map: L.Map, view: InitialView) {
  quietly(map, () => {
    if ("bounds" in view) map.fitBounds(view.bounds, { animate: false, padding: [28, 28], maxZoom: view.maxZoom ?? 15 });
    else map.setView(view.center, view.zoom, { animate: false });
  });
}

/**
 * A Leaflet map in the element: created once, resized with its box, removed on unmount.
 * Returns null until the map exists.
 */
export function useLeafletMap(ref: RefObject<HTMLDivElement | null>, initial: () => InitialView, options?: L.MapOptions): L.Map | null {
  const [map, setMap] = useState<L.Map | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const m = L.map(el, { zoomSnap: 0.5, ...options });
    m.attributionControl.setPrefix(false);
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m);
    applyView(m, initial());
    // Modals and panels change size after the map is made; tiles would be missing without this.
    const resize = new ResizeObserver(() => quietly(m, () => m.invalidateSize({ animate: false })));
    resize.observe(el);
    setMap(m);
    return () => {
      resize.disconnect();
      m.remove();
      setMap(null);
    };
    // Created once per element. Later changes go through the map itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return map;
}

/** A teardrop pin, tip on the point. */
export function pinIcon(tone: "brand" | "dark" = "brand") {
  return L.divIcon({
    className: "map-pin-icon",
    html: `<span class="map-pin map-pin-${tone}"></span>`,
    iconSize: [30, 40],
    iconAnchor: [15, 37],
  });
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A price label pinned to a point, like on hotel sites. Tones: close to the budget, instant deal, hidden deals. */
export function labelIcon(text: string, tone: "standard" | "instant" | "hidden", active = false) {
  return L.divIcon({
    className: "map-label-icon",
    html: `<span class="map-label map-label-${tone}${active ? " is-active" : ""}">${escapeHtml(text)}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Rounded to 5 decimals (about a metre): enough for a search area, and keeps URLs short. */
export function bboxOf(map: L.Map): string {
  const b = map.getBounds();
  // Zoomed far out, the view can run past the edges of the world; the API only takes real coordinates.
  const r = (n: number, limit: number) => Math.round(Math.max(-limit, Math.min(limit, n)) * 1e5) / 1e5;
  return [r(b.getWest(), 180), r(b.getSouth(), 90), r(b.getEast(), 180), r(b.getNorth(), 90)].join(",");
}

export function parseBbox(bbox: string | null): L.LatLngBounds | null {
  if (!bbox) return null;
  const n = bbox.split(",").map(Number);
  if (n.length !== 4 || n.some(Number.isNaN)) return null;
  return L.latLngBounds([n[1], n[0]], [n[3], n[2]]);
}

