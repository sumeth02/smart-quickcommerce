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

async function isBraveBrowser() {
  try {
    return Boolean(navigator?.brave && (await navigator.brave.isBrave()));
  } catch {
    return false;
  }
}

function isUserDeniedError(err, permState) {
  if (err?.code !== 1) return false;
  if (permState === "denied") return true;
  if (permState === "granted") return false;
  return /user denied/i.test(err?.message || "");
}

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function reverseGeocode(lat, lng) {
  try {
    const info = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      4000
    );
    const addr = info?.address;
    return addr?.road || addr?.neighbourhood || addr?.suburb || addr?.city || addr?.town || "Current location";
  } catch {
    return "Current location";
  }
}

/**
 * Resolve the user's real device location using the browser Geolocation API.
 * Retries both high-accuracy and standard-accuracy modes when permission is granted,
 * never jumps to an inaccurate ISP/IP city, and reports the actual browser diagnostic.
 */
export async function detectLiveLocation() {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    const err = new Error("Geolocation is not supported in this browser. Search your address or click on the map.");
    err.code = "UNAVAILABLE";
    throw err;
  }

  let lastError = null;
  let lastPermState = await getBrowserPermissionState();

  const attempts = [
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
  ];

  for (const options of attempts) {
    try {
      const pos = await requestBrowserPosition(options);
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const label = await reverseGeocode(lat, lng);
      return { lat, lng, label };
    } catch (err) {
      lastError = err;
      lastPermState = await getBrowserPermissionState();
      console.warn("[geolocation]", {
        enableHighAccuracy: options.enableHighAccuracy,
        code: err?.code,
        message: err?.message,
        permission: lastPermState
      });

      if (isUserDeniedError(err, lastPermState)) {
        const denied = new Error(
          "Location access is blocked in your browser. Allow it in site settings, or search your address above."
        );
        denied.code = "PERMISSION_DENIED";
        throw denied;
      }
      // Continue to the next accuracy mode even if code === 1 while permission === "granted"
    }
  }

  const rawDetail = lastError?.message ? ` (${lastError.message})` : "";

  if (lastError?.code === 1) {
    const brave = await isBraveBrowser();
    const err = new Error(
      brave
        ? `Brave could not retrieve your device location even though permission is allowed. Disable Brave Shields for this site or test in Chrome/Edge, or search your address above.${rawDetail}`
        : `Your browser could not retrieve your location even though site permission is allowed. Search your address or click on the map.${rawDetail}`
    );
    err.code = "BROWSER_BLOCKED";
    throw err;
  }

  if (lastError?.code === 3) {
    const timeoutErr = new Error(
      "Could not get your location in time. Try again, search your address, or click on the map."
    );
    timeoutErr.code = "TIMEOUT";
    throw timeoutErr;
  }

  const unavailableErr = new Error(
    `Your device could not determine your location right now. Search your address or click on the map.${rawDetail}`
  );
  unavailableErr.code = "UNAVAILABLE";
  throw unavailableErr;
}
