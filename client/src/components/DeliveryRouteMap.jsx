import { useEffect, useRef } from "react";
import L from "leaflet";

const STORE_PIN_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9 4.5 4h15L21 9"/><path d="M5 12v8h14v-8"/><path d="M9 20v-5h6v5"/></svg>';
const HOME_PIN_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>';
const RIDER_PIN_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';

function makePin(svgHtml, className) {
  return L.divIcon({
    html: `<span class="map-pin-inner">${svgHtml}</span>`,
    className,
    iconSize: [30, 30],
    iconAnchor: [15, 15]
  });
}

export default function DeliveryRouteMap({ store, destination, orderStatus }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !store || !destination) return undefined;
    if (!Number.isFinite(destination.lat) || !Number.isFinite(destination.lng)) return undefined;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: false
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18
    }).addTo(map);

    const storePt = [store.lat, store.lng];
    const destPt = [destination.lat, destination.lng];

    L.marker(storePt, { icon: makePin(STORE_PIN_SVG, "map-pin map-pin-store") })
      .addTo(map)
      .bindTooltip(store.name || "Dark Store");

    L.marker(destPt, { icon: makePin(HOME_PIN_SVG, "map-pin map-pin-customer") })
      .addTo(map)
      .bindTooltip(destination.label || "Delivery address");

    L.polyline([storePt, destPt], {
      color: "#00a6a0",
      weight: 3.5,
      dashArray: "6 6"
    }).addTo(map);

    if (orderStatus === "OUT_FOR_DELIVERY") {
      const midPt = [(store.lat + destination.lat) / 2, (store.lng + destination.lng) / 2];
      L.marker(midPt, { icon: makePin(RIDER_PIN_SVG, "map-pin map-pin-rider") })
        .addTo(map)
        .bindTooltip("Rider on the way");
    }

    const bounds = L.latLngBounds([storePt, destPt]).pad(0.28);
    map.fitBounds(bounds);
    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 100);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [store, destination, orderStatus]);

  if (!store || !Number.isFinite(destination?.lat) || !Number.isFinite(destination?.lng)) {
    return null;
  }

  return (
    <div className="tracking-map-wrap">
      <div ref={containerRef} className="tracking-map" aria-label="Delivery route map" />
    </div>
  );
}
