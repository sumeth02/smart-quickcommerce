const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

export function haversineKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h)) * 100) / 100;
}

export function findNearestStoreClient(stores, point) {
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

function requestBrowserPosition(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

async function getBrowserPermissionState() {
  try {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return null;
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status?.state || null; // "granted" | "prompt" | "denied"
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 4500, externalSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

export function formatNominatimLabel(item) {
  if (!item) return "Selected address";
  const addr = item.address;
  if (addr) {
    const street = [addr.house_number, addr.road].filter(Boolean).join(" ").trim();
    const area = addr.neighbourhood || addr.suburb || addr.city_district || addr.city || addr.town || addr.village;
    if (street && area) return `${street}, ${area}`;
    if (street) return street;
    if (area) return area;
  }
  return item.display_name?.split(",").slice(0, 2).join(", ").trim() || "Selected address";
}

export async function searchAddresses(rawQuery, signal) {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q=${encodeURIComponent(trimmed)}`;
  const data = await fetchJsonWithTimeout(url, 5000, signal);
  return Array.isArray(data) ? data : [];
}

export async function reverseGeocode(lat, lng, signal) {
  try {
    const info = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${lat}&lon=${lng}`,
      4000,
      signal
    );
    const addr = info?.address;
    if (!addr) return null;
    const street = [addr.house_number, addr.road].filter(Boolean).join(" ").trim();
    const area = addr.neighbourhood || addr.suburb || addr.city_district || addr.city || addr.town || addr.village;
    if (street && area && street !== area) return `${street}, ${area}`;
    return street || area || null;
  } catch {
    return null;
  }
}

/**
 * Resolve the user's device location cleanly.
 * Calls `getCurrentPosition` synchronously before any `await` to preserve transient user activation
 * across privacy-hardened browsers, and reports clean customer-facing messages on failure.
 */
export async function detectLiveLocation() {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    const err = new Error("Automatic location isn't available in this browser. Search your address or click on the map.");
    err.code = "UNAVAILABLE";
    throw err;
  }

  // Initiate the exact 1e48392 geolocation call synchronously inside the click handler (before any await)
  let firstPromise = requestBrowserPosition({
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 60000
  });

  let lastError = null;
  const resolvePosition = async (promise) => {
    const pos = await promise;
    const lat = Number(pos.coords.latitude.toFixed(6));
    const lng = Number(pos.coords.longitude.toFixed(6));
    const label = (await reverseGeocode(lat, lng)) || "Current location";
    return { lat, lng, label };
  };

  try {
    return await resolvePosition(firstPromise);
  } catch (err) {
    lastError = err;
  }

  const permState = await getBrowserPermissionState();
  if (lastError?.code === 1 && permState === "denied") {
    const denied = new Error(
      "Location access is blocked for this site. Allow location in browser settings, or enter your address above."
    );
    denied.code = "PERMISSION_DENIED";
    throw denied;
  }

  // Fallback attempt with standard network/Wi-Fi accuracy when permission isn't explicitly denied
  try {
    return await resolvePosition(
      requestBrowserPosition({
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 300000
      })
    );
  } catch (retryErr) {
    lastError = retryErr;
  }

  const finalPerm = await getBrowserPermissionState();
  if (lastError?.code === 1 && finalPerm === "denied") {
    const denied = new Error(
      "Location access is blocked for this site. Allow location in browser settings, or enter your address above."
    );
    denied.code = "PERMISSION_DENIED";
    throw denied;
  }

  if (lastError?.code === 3) {
    const timeoutErr = new Error(
      "Location detection took too long. Enter your street address above or drop a pin on the map."
    );
    timeoutErr.code = "TIMEOUT";
    throw timeoutErr;
  }

  const unavailableErr = new Error(
    "Automatic location isn't available from your browser right now. Enter your street address above or click on the map."
  );
  unavailableErr.code = "UNAVAILABLE";
  throw unavailableErr;
}
