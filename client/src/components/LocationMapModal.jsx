import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { api } from "../api.js";
import {
  detectLiveLocation,
  findNearestStoreClient,
  formatNominatimLabel,
  reverseGeocode,
  searchAddresses
} from "../utils/geolocation.js";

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
  initialError = "",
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
  const searchInputRef = useRef(null);
  const searchAbortRef = useRef(null);
  const reverseAbortRef = useRef(null);
  const lastFetchedQueryRef = useRef("");

  const [stores, setStores] = useState([]);
  const [draft, setDraft] = useState(() => readSavedDraft() || initialLocation);
  const query = route?.mapQ ?? "";
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [statusError, setStatusError] = useState(initialError);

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
    if (initialError) {
      setStatusError(initialError);
      searchInputRef.current?.focus();
    }
  }, [initialError]);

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
      const list = await searchAddresses(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      setResults(list);
      if (list.length === 0) {
        setStatusError("No matching address found. Try another street name or click directly on the map.");
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      lastFetchedQueryRef.current = "";
      setStatusError("Could not search addresses right now. Click directly on the map or pick a hub below.");
    } finally {
      if (searchAbortRef.current === controller) {
        setSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      reverseAbortRef.current?.abort();
    };
  }, []);

  // Automatically fetch autocomplete / restore results when /map?q=... changes or reloads
  useEffect(() => {
    const trimmed = (route?.mapQ || "").trim();
    if (!trimmed) {
      lastFetchedQueryRef.current = "";
      setResults([]);
      return undefined;
    }
    if (trimmed.length >= 3 && lastFetchedQueryRef.current !== trimmed) {
      const timer = setTimeout(() => runSearch(trimmed), 300);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [route?.mapQ, runSearch]);

  const coverage = useMemo(() => findNearestStoreClient(stores, draft), [stores, draft]);

  const resolvePinnedAddress = useCallback(
    async (lat, lng) => {
      if (reverseAbortRef.current) reverseAbortRef.current.abort();
      const controller = new AbortController();
      reverseAbortRef.current = controller;

      const fixedLat = Number(lat.toFixed(6));
      const fixedLng = Number(lng.toFixed(6));
      commitDraft({ label: "Selected delivery spot", lat: fixedLat, lng: fixedLng });
      setResolvingAddress(true);

      const addressLabel = await reverseGeocode(fixedLat, fixedLng, controller.signal);
      if (controller.signal.aborted) return;
      setResolvingAddress(false);
      if (addressLabel) {
        commitDraft({ label: addressLabel, lat: fixedLat, lng: fixedLng });
      }
    },
    [commitDraft]
  );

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

    map.on("click", (e) => {
      setStatusError("");
      resolvePinnedAddress(e.latlng.lat, e.latlng.lng);
    });

    pin.on("dragend", () => {
      const pos = pin.getLatLng();
      setStatusError("");
      resolvePinnedAddress(pos.lat, pos.lng);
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

  // Draw dark stores + 3 km delivery radius circles using Pantone 1837 C / 3272 C
  useEffect(() => {
    const layer = storeLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const s of stores) {
      if (!s.isOpen) continue;
      L.circle([s.lat, s.lng], {
        radius: s.radiusKm * 1000,
        color: "#00a6a0",
        weight: 1.75,
        fillColor: "#81d8d0",
        fillOpacity: 0.18
      }).addTo(layer);

      const marker = L.marker([s.lat, s.lng], {
        icon: makeDivIcon("🏬", "map-pin map-pin-store")
      }).addTo(layer);

      marker.bindTooltip(`${s.name} (${s.radiusKm} km zone)`, { direction: "top" });
      marker.on("click", () => {
        reverseAbortRef.current?.abort();
        setResolvingAddress(false);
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
    if (!trimmed) {
      searchInputRef.current?.focus();
      return;
    }
    updateRoute?.({ mapQ: trimmed });
    await runSearch(trimmed);
  };

  const pickSearchResult = (item) => {
    reverseAbortRef.current?.abort();
    setResolvingAddress(false);
    const lat = Number(Number(item.lat).toFixed(6));
    const lng = Number(Number(item.lon).toFixed(6));
    const shortLabel = formatNominatimLabel(item);
    commitDraft({ label: shortLabel, lat, lng });
    setResults([]);
    setStatusError("");
    lastFetchedQueryRef.current = shortLabel;
    updateRoute?.({ mapQ: "" }, { replace: true });
  };

  const handleUseCurrentLocation = async () => {
    setLocating(true);
    setStatusError("");
    try {
      const detected = await detectLiveLocation();
      commitDraft({ label: detected.label, lat: detected.lat, lng: detected.lng });
    } catch (err) {
      setStatusError(
        err?.message || "Automatic location isn't available right now. Enter your street address above or click on the map."
      );
      searchInputRef.current?.focus();
    } finally {
      setLocating(false);
    }
  };

  const snapToNearestStore = () => {
    if (!coverage.nearestAny) return;
    reverseAbortRef.current?.abort();
    setResolvingAddress(false);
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
            ref={searchInputRef}
            type="search"
            placeholder="Enter your street or neighborhood (e.g. Rue de Rivoli, Paris)…"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
          />
          <button type="submit" className="map-action-btn" disabled={searching}>
            {searching ? "Searching…" : "Search"}
          </button>
          <button type="button" className="map-action-btn gps" onClick={handleUseCurrentLocation} disabled={locating}>
            {locating ? "Locating…" : "📍 Current location"}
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
              onClick={() => {
                reverseAbortRef.current?.abort();
                setResolvingAddress(false);
                setStatusError("");
                commitDraft(p);
              }}
            >
              🏬 {p.label}
            </button>
          ))}
        </div>

        <div ref={mapElRef} className="map-canvas" aria-label="Interactive delivery zone map" />
        <p className="map-tip">Tip: Type your street above, click on the map, or drag the pin. Aqua circles show 3 km delivery zones.</p>

        {statusError && <p className="map-status info">{statusError}</p>}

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
            <small>{resolvingAddress ? "Finding street address…" : `${draft.lat.toFixed(4)}, ${draft.lng.toFixed(4)}`}</small>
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
