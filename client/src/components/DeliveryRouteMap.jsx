import { useEffect, useRef } from "react";
import L from "leaflet";

function makePin(emoji, className) {
  return L.divIcon({
    html: `<span class="map-pin-inner">${emoji}</span>`,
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

    L.marker(storePt, { icon: makePin("🏬", "map-pin map-pin-store") })
      .addTo(map)
      .bindTooltip(store.name || "Dark Store");

    L.marker(destPt, { icon: makePin("🏠", "map-pin map-pin-customer") })
      .addTo(map)
      .bindTooltip(destination.label || "Delivery address");

    L.polyline([storePt, destPt], {
      color: "#0abab5",
      weight: 3.5,
      dashArray: "6 6"
    }).addTo(map);

    if (orderStatus === "OUT_FOR_DELIVERY") {
      const midPt = [(store.lat + destination.lat) / 2, (store.lng + destination.lng) / 2];
      L.marker(midPt, { icon: makePin("🛵", "map-pin map-pin-rider") })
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
