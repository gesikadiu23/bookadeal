import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Crosshair, LocateFixed, MousePointerClick } from "lucide-react";
import { ALBANIA, applyView, pinIcon, useLeafletMap, type LatLngTuple } from "../../lib/map";

export interface Pin {
  latitude: number;
  longitude: number;
}

/**
 * The host clicks the map where the property is, then drags the pin to fine-tune it.
 * Before there's a pin, the map follows the city typed in the form.
 */
export function LocationPicker({
  value,
  onChange,
  cityCenter,
  cityName,
  invalid,
}: {
  value: Pin | null;
  onChange: (pin: Pin) => void;
  /** Where the city's listings are, if we know the city. */
  cityCenter: LatLngTuple | null;
  cityName: string;
  invalid?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useLeafletMap(el, () =>
    value ? { center: [value.latitude, value.longitude], zoom: 16 } : cityCenter ? { center: cityCenter, zoom: 13 } : { bounds: ALBANIA },
  );
  const marker = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string>();

  const place = (lat: number, lng: number) =>
    onChangeRef.current({ latitude: Math.round(lat * 1e6) / 1e6, longitude: Math.round(lng * 1e6) / 1e6 });

  // Click anywhere to put the pin there.
  useEffect(() => {
    if (!map) return;
    const click = (e: L.LeafletMouseEvent) => place(e.latlng.lat, e.latlng.lng);
    map.on("click", click);
    return () => {
      map.off("click", click);
    };
  }, [map]);

  // Keep the marker where the form says.
  useEffect(() => {
    if (!map) return;
    if (!value) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    const at: LatLngTuple = [value.latitude, value.longitude];
    if (!marker.current) {
      marker.current = L.marker(at, { icon: pinIcon(), draggable: true, autoPan: true, keyboard: true, title: "Your property" }).addTo(map);
      marker.current.on("dragend", () => {
        const p = marker.current!.getLatLng();
        place(p.lat, p.lng);
      });
    } else {
      marker.current.setLatLng(at);
    }
    // A pin dropped (or loaded) on a zoomed-out map: zoom in so it can be placed exactly.
    if (map.getZoom() < 11) map.setView(at, 15);
    else if (!map.getBounds().pad(-0.1).contains(at)) map.panTo(at);
  }, [map, value?.latitude, value?.longitude]);

  // Until there's a pin, follow the city the host types.
  const lastCity = useRef(cityCenter?.join());
  useEffect(() => {
    if (!map || value || !cityCenter || cityCenter.join() === lastCity.current) return;
    lastCity.current = cityCenter.join();
    map.flyTo(cityCenter, 13, { duration: 0.8 });
  }, [map, cityCenter, value]);

  const locate = () => {
    if (!navigator.geolocation) return setGeoError("This browser can't share its location.");
    setLocating(true);
    setGeoError(undefined);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        place(pos.coords.latitude, pos.coords.longitude);
        map?.setView([pos.coords.latitude, pos.coords.longitude], 17);
      },
      () => {
        setLocating(false);
        setGeoError("We couldn't get your location. Click the map instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const recentre = () => {
    if (!map) return;
    if (value) map.flyTo([value.latitude, value.longitude], 17, { duration: 0.6 });
    else if (cityCenter) map.flyTo(cityCenter, 13, { duration: 0.6 });
    else applyView(map, { bounds: ALBANIA });
  };

  return (
    <div className="stack" style={{ ["--gap" as string]: "8px" }}>
      <div className={`map-box map-picker${invalid ? " is-invalid" : ""}`}>
        <div ref={el} className="map-canvas-el" aria-label="Map: click where your property is" />
        {!value && (
          <div className="map-hint">
            <MousePointerClick /> Click the map where your property is
          </div>
        )}
      </div>
      <div className="row wrap small" style={{ ["--gap" as string]: "8px" }}>
        <button type="button" className="btn btn-sm" onClick={locate} disabled={locating}>
          <LocateFixed /> {locating ? "Finding you…" : "Use my current location"}
        </button>
        <button type="button" className="btn btn-sm btn-subtle" onClick={recentre}>
          <Crosshair /> {value ? "Back to the pin" : cityName.trim() ? `Show ${cityName.trim()}` : "Show all of Albania"}
        </button>
        <span className="spacer" />
        {value ? (
          <span className="muted">
            Pinned at {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)} · drag the pin to adjust
          </span>
        ) : (
          <span className="muted">{invalid ? <span style={{ color: "var(--danger)" }}>Pin your property to continue.</span> : "No pin yet."}</span>
        )}
      </div>
      {geoError && <span className="hint" style={{ color: "var(--danger)" }}>{geoError}</span>}
    </div>
  );
}
