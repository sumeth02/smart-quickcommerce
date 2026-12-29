import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { api } from "../api.js";
import { detectLiveLocation, findNearestStoreClient } from "../utils/geolocation.js";

const DRAFT_STORAGE_KEY = "sqgs.mapDraft";

function readSavedDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_STORAGE_KEY) || "null");
    if (saved && typeof saved.label === "string" && Number.isFinite(saved.lat) && Number.isFinite(saved.lng)) {
      return saved;
    }
  } catch {
    /* ignore storage errors */
  }
  return null;
}

function saveDraft(draft) {
  try {
    if (draft) sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
}

function makeDivIcon(emoji, className) {
  return L.divIcon({
    html: `<span class="map-pin-inner">${emoji}</span>`,
    className,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
}

export default function LocationMapModal({
  initialLocation,
  presets,
  route,
  updateRoute,
  onSelectLocation,
  onClose
}) {
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const pinRef = useRef(null);
  const storeLayerRef = useRef(null);
  const searchAbortRef = useRef(null);
  const lastFetchedQueryRef = useRef("");

  const [stores, setStores] = useState([]);
  const [draft, setDraft] = useState(() => readSavedDraft() || initialLocation);
  const query = route?.mapQ ?? "";
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [statusError, setStatusError] = useState("");

  const commitDraft = useCallback((nextDraft) => {
    setDraft(nextDraft);
    saveDraft(nextDraft);
  }, []);

  const prevInitialKeyRef = useRef(
    initialLocation ? `${initialLocation.lat},${initialLocation.lng},${initialLocation.label}` : ""
  );

  useEffect(() => {
    if (!initialLocation) return;
    const key = `${initialLocation.lat},${initialLocation.lng},${initialLocation.label}`;
    if (key !== prevInitialKeyRef.current) {
      prevInitialKeyRef.current = key;
      setDraft(initialLocation);
      saveDraft(initialLocation);
    }
  }, [initialLocation]);

  useEffect(() => {
    api.darkStores().then(setStores).catch(() => setStores([]));
  }, []);

  const runSearch = useCallback(async (rawQuery) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setResults([]);
      lastFetchedQueryRef.current = "";
      return;
    }

    if (searchAbortRef.current) searchAbortRef.current.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    lastFetchedQueryRef.current = trimmed;

    setSearching(true);
    setStatusError("");
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q=${encodeURIComponent(trimmed)}`;
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      if (!res.ok) throw new Error("Address lookup failed");
      const data = await res.json();
      if (controller.signal.aborted) return;
      const list = Array.isArray(data) ? data : [];
      setResults(list);
      if (list.length === 0) {
        setStatusError("No matching address found. Try another street or click directly on the map.");
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      lastFetchedQueryRef.current = "";
      setStatusError("Could not search address right now. You can click directly on the map or pick a hub below.");
    } finally {
      if (searchAbortRef.current === controller) {
        setSearching(false);
      }
    }
  }, []);

  useEffect(() => () => searchAbortRef.current?.abort(), []);

  // Automatically restore search results on reload when /map?q=... is in the URL
  useEffect(() => {
    const trimmed = (route?.mapQ || "").trim();
    if (trimmed) {
      if (lastFetchedQueryRef.current !== trimmed) {
        runSearch(trimmed);
      }
    } else {
      lastFetchedQueryRef.current = "";
      setResults([]);
    }
  }, [route?.mapQ, runSearch]);

  const coverage = useMemo(() => findNearestStoreClient(stores, draft), [stores, draft]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return undefined;

    const startPoint = readSavedDraft() || initialLocation;
    const map = L.map(mapElRef.current, {
      center: [startPoint.lat, startPoint.lng],
      zoom: 13,
      zoomControl: true
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19
    }).addTo(map);

    const storeLayer = L.layerGroup().addTo(map);
    const pin = L.marker([startPoint.lat, startPoint.lng], {
      draggable: true,
      icon: makeDivIcon("📍", "map-pin map-pin-customer")
    }).addTo(map);

    const applyPoint = (lat, lng, label) => {
      setStatusError("");
      commitDraft({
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
        color: "#0abab5",
        weight: 1.75,
        fillColor: "#81d8d0",
        fillOpacity: 0.18
      }).addTo(layer);

      const marker = L.marker([s.lat, s.lng], {
        icon: makeDivIcon("🏬", "map-pin map-pin-store")
      }).addTo(layer);

      marker.bindTooltip(`${s.name} (${s.radiusKm} km zone)`, { direction: "top" });
      marker.on("click", () => {
        setStatusError("");
        commitDraft({
          label: s.name.replace("Dark Store - ", ""),
          lat: s.lat,
          lng: s.lng
        });
      });
    }
  }, [stores, commitDraft]);

  const handleQueryChange = (val) => {
    setStatusError("");
    if (!val.trim()) {
      setResults([]);
      lastFetchedQueryRef.current = "";
    }
    updateRoute?.({ mapQ: val }, { replace: true, debounce: true });
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    updateRoute?.({ mapQ: trimmed });
    await runSearch(trimmed);
  };

  const pickSearchResult = (item) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const shortLabel = item.display_name.split(",").slice(0, 2).join(", ").trim();
    const nextDraft = { label: shortLabel || "Selected address", lat, lng };
    commitDraft(nextDraft);
    setResults([]);
    setStatusError("");
    lastFetchedQueryRef.current = shortLabel;
    updateRoute?.({ mapQ: "" }, { replace: true });
  };

  const handleUseGps = async () => {
    setLocating(true);
    setStatusError("");
    try {
      const detected = await detectLiveLocation();
      commitDraft({ label: detected.label, lat: detected.lat, lng: detected.lng });
    } catch (err) {
      setStatusError(
        err?.message || "Could not determine your location right now. Search an address or click on the map."
      );
    } finally {
      setLocating(false);
    }
  };

  const snapToNearestStore = () => {
    if (!coverage.nearestAny) return;
    const { store } = coverage.nearestAny;
    setStatusError("");
    commitDraft({
      label: store.name.replace("Dark Store - ", ""),
      lat: store.lat,
      lng: store.lng
    });
  };

  const handleConfirm = () => {
    saveDraft(null);
    onSelectLocation(draft);
  };

  const handleClose = () => {
    saveDraft(null);
    onClose();
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="map-picker-title" onClick={handleClose}>
      <div className="modal-content map-modal" onClick={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <h2 id="map-picker-title">🗺️ Choose Delivery Location</h2>
          <button type="button" className="icon" onClick={handleClose} aria-label="Close map">✕</button>
        </div>

        <form className="map-search-row" onSubmit={handleSearch}>
          <input
            type="search"
            placeholder="Search street or neighborhood (e.g. Rue de Rivoli, Paris)…"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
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
              onClick={() => { setStatusError(""); commitDraft(p); }}
            >
              🏬 {p.label}
            </button>
          ))}
        </div>

        <div ref={mapElRef} className="map-canvas" aria-label="Interactive delivery zone map" />
        <p className="map-tip">Tip: Click anywhere on the map or drag 📍 to set your delivery spot. Aqua circles show 3 km delivery zones.</p>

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
            onClick={handleConfirm}
          >
            Confirm Location
          </button>
        </div>
      </div>
    </div>
  );
}
