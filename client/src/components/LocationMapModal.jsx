import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { api } from "../api.js";

const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

function haversineKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h)) * 100) / 100;
}

function findNearestStoreClient(stores, point) {
  let nearestAny = null;
  let nearestCovered = null;
  for (const store of stores) {
    if (!store.isOpen) continue;
    const dist = haversineKm(point, store);
    if (!nearestAny || dist < nearestAny.distanceKm) {
      nearestAny = { store, distanceKm: dist };
    }
    if (dist <= store.radiusKm && (!nearestCovered || dist < nearestCovered.distanceKm)) {
      nearestCovered = { store, distanceKm: dist };
    }
  }
  return { nearestCovered, nearestAny };
}

function makeDivIcon(emoji, className) {
  return L.divIcon({
    html: `<span class="map-pin-inner">${emoji}</span>`,
    className,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
}

export default function LocationMapModal({ initialLocation, presets, onSelectLocation, onClose }) {
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const pinRef = useRef(null);
  const storeLayerRef = useRef(null);

  const [stores, setStores] = useState([]);
  const [draft, setDraft] = useState(initialLocation);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [statusError, setStatusError] = useState("");

  useEffect(() => {
    api.darkStores().then(setStores).catch(() => setStores([]));
  }, []);

  const coverage = useMemo(() => findNearestStoreClient(stores, draft), [stores, draft]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return undefined;

    const map = L.map(mapElRef.current, {
      center: [initialLocation.lat, initialLocation.lng],
      zoom: 13,
      zoomControl: true
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19
    }).addTo(map);

    const storeLayer = L.layerGroup().addTo(map);
    const pin = L.marker([initialLocation.lat, initialLocation.lng], {
      draggable: true,
      icon: makeDivIcon("📍", "map-pin map-pin-customer")
    }).addTo(map);

    const applyPoint = (lat, lng, label) => {
      setStatusError("");
      setDraft({
        label: label || `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6))
      });
    };

    map.on("click", (e) => {
      applyPoint(e.latlng.lat, e.latlng.lng);
    });

    pin.on("dragend", () => {
      const pos = pin.getLatLng();
      applyPoint(pos.lat, pos.lng);
    });

    mapRef.current = map;
    pinRef.current = pin;
    storeLayerRef.current = storeLayer;

    // Ensure Leaflet renders full container dimensions inside the modal
    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      pinRef.current = null;
      storeLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync pin position & pan map whenever draft coordinates change
  useEffect(() => {
    if (pinRef.current && mapRef.current) {
      pinRef.current.setLatLng([draft.lat, draft.lng]);
      mapRef.current.panTo([draft.lat, draft.lng], { animate: true });
    }
  }, [draft.lat, draft.lng]);

  // Draw dark stores + 3 km delivery radius circles
  useEffect(() => {
    const layer = storeLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const s of stores) {
      if (!s.isOpen) continue;
      L.circle([s.lat, s.lng], {
        radius: s.radiusKm * 1000,
        color: "#1d4ed8",
        weight: 1.5,
        fillColor: "#3b82f6",
        fillOpacity: 0.1
      }).addTo(layer);

      const marker = L.marker([s.lat, s.lng], {
        icon: makeDivIcon("🏬", "map-pin map-pin-store")
      }).addTo(layer);

      marker.bindTooltip(`${s.name} (${s.radiusKm} km zone)`, { direction: "top" });
      marker.on("click", () => {
        setStatusError("");
        setDraft({
          label: s.name.replace("Dark Store - ", ""),
          lat: s.lat,
          lng: s.lng
        });
      });
    }
  }, [stores]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearching(true);
    setStatusError("");
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q=${encodeURIComponent(trimmed)}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error("Address lookup failed");
      const data = await res.json();
      setResults(Array.isArray(data) ? data : []);
      if (!Array.isArray(data) || data.length === 0) {
        setStatusError("No matching address found. Try another street or click directly on the map.");
      }
    } catch {
      setStatusError("Could not search address right now. You can click directly on the map or pick a hub below.");
    } finally {
      setSearching(false);
    }
  };

  const pickSearchResult = (item) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const shortLabel = item.display_name.split(",").slice(0, 2).join(", ").trim();
    setDraft({ label: shortLabel || "Selected address", lat, lng });
    setResults([]);
    setStatusError("");
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setStatusError("Geolocation is not supported by your browser. Click the map or search your address.");
      return;
    }
    setLocating(true);
    setStatusError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        let label = "Current location";
        try {
          const rev = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
          );
          if (rev.ok) {
            const info = await rev.json();
            const road = info?.address?.road || info?.address?.suburb || info?.address?.city;
            if (road) label = road;
          }
        } catch {
          /* keep default label */
        }
        setDraft({ label, lat, lng });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === 1) {
          setStatusError("Location permission denied. Allow browser location access or click directly on the map.");
        } else if (err.code === 3) {
          setStatusError("GPS request timed out. Try again or pick your street on the map.");
        } else {
          setStatusError("Unable to detect your GPS location. Search an address or drop a pin on the map.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const snapToNearestStore = () => {
    if (!coverage.nearestAny) return;
    const { store } = coverage.nearestAny;
    setStatusError("");
    setDraft({
      label: store.name.replace("Dark Store - ", ""),
      lat: store.lat,
      lng: store.lng
    });
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="map-picker-title" onClick={onClose}>
      <div className="modal-content map-modal" onClick={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <h2 id="map-picker-title">🗺️ Choose Delivery Location</h2>
          <button type="button" className="icon" onClick={onClose} aria-label="Close map">✕</button>
        </div>

        <form className="map-search-row" onSubmit={handleSearch}>
          <input
            type="search"
            placeholder="Search street or neighborhood (e.g. Rue de Rivoli, Paris)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="map-action-btn" disabled={searching}>
            {searching ? "Searching…" : "Search"}
          </button>
          <button type="button" className="map-action-btn gps" onClick={handleUseGps} disabled={locating}>
            {locating ? "Locating…" : "📍 My GPS"}
          </button>
        </form>

        {results.length > 0 && (
          <ul className="map-search-results">
            {results.map((r) => (
              <li key={r.place_id}>
                <button type="button" onClick={() => pickSearchResult(r)}>
                  📍 {r.display_name}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="map-presets">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              className={draft.label === p.label ? "chip active" : "chip"}
              onClick={() => { setStatusError(""); setDraft(p); }}
            >
              🏬 {p.label}
            </button>
          ))}
        </div>

        <div ref={mapElRef} className="map-canvas" aria-label="Interactive delivery zone map" />
        <p className="map-tip">Tip: Click anywhere on the map or drag 📍 to set your delivery spot. Blue circles show 3 km delivery zones.</p>

        {statusError && <p className="map-status error">{statusError}</p>}

        {stores.length > 0 && (
          coverage.nearestCovered ? (
            <div className="map-status ok">
              ✅ Delivered by <strong>{coverage.nearestCovered.store.name}</strong> ({coverage.nearestCovered.distanceKm} km away · ~10 min)
            </div>
          ) : coverage.nearestAny ? (
            <div className="map-status warn">
              <span>
                ⚠️ Outside delivery zone ({coverage.nearestAny.distanceKm} km from {coverage.nearestAny.store.name}; max {coverage.nearestAny.store.radiusKm} km).
              </span>
              <button type="button" className="map-snap-btn" onClick={snapToNearestStore}>
                Use {coverage.nearestAny.store.name.replace("Dark Store - ", "")}
              </button>
            </div>
          ) : null
        )}

        <div className="map-footer">
          <div className="map-coords">
            <strong>{draft.label}</strong>
            <small>{draft.lat.toFixed(4)}, {draft.lng.toFixed(4)}</small>
          </div>
          <button
            type="button"
            className="checkout map-confirm-btn"
            onClick={() => {
              onSelectLocation(draft);
              onClose();
            }}
          >
            Confirm Location
          </button>
        </div>
      </div>
    </div>
  );
}
