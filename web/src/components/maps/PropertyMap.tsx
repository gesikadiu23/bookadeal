import { useEffect, useRef } from "react";
import L from "leaflet";
import { ExternalLink } from "lucide-react";
import { pinIcon, useLeafletMap } from "../../lib/map";

/** Where the stay is, on the property page. Scroll-wheel zoom stays off so the page scrolls past it. */
export function PropertyMap({ latitude, longitude, name }: { latitude: number; longitude: number; name: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useLeafletMap(el, () => ({ center: [latitude, longitude], zoom: 15 }), { scrollWheelZoom: false });

  useEffect(() => {
    if (!map) return;
    const marker = L.marker([latitude, longitude], { icon: pinIcon(), title: name, keyboard: false }).addTo(map);
    map.setView([latitude, longitude], map.getZoom());
    return () => {
      marker.remove();
    };
  }, [map, latitude, longitude, name]);

  const osm = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;
  return (
    <div className="stack" style={{ ["--gap" as string]: "8px" }}>
      <div className="map-box map-property">
        <div ref={el} className="map-canvas-el" aria-label={`Map showing where ${name} is`} />
      </div>
      <a className="small" href={osm} target="_blank" rel="noreferrer">
        Open a bigger map <ExternalLink size={12} style={{ verticalAlign: -1 }} />
      </a>
    </div>
  );
}
