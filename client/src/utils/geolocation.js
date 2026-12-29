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

async function fetchApproximateIpLocation() {
  const providers = [
    async () => {
      const data = await fetchJsonWithTimeout("https://get.geojs.io/v1/ip/geo.json", 4500);
      const lat = Number(data?.latitude);
      const lng = Number(data?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("Invalid geojs response");
      return {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        label: data?.city ? `${data.city} (approx.)` : "Current area (approx.)",
        approximate: true
      };
    },
    async () => {
      const data = await fetchJsonWithTimeout("https://ipapi.co/json/", 4500);
      const lat = Number(data?.latitude);
      const lng = Number(data?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("Invalid ipapi response");
      return {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        label: data?.city ? `${data.city} (approx.)` : "Current area (approx.)",
        approximate: true
      };
    }
  ];

  for (const load of providers) {
    try {
      return await load();
    } catch {
      /* try next provider */
    }
  }
  return null;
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

function isUserDeniedError(err, permState) {
  if (err?.code !== 1) return false;
  if (permState === "denied") return true;
  if (permState === "granted") return false; // OS-level block (e.g. Windows Location Services off)
  return /user denied/i.test(err?.message || "");
}

/**
 * Resolve the user's live coordinates reliably:
 * 1. Try high-accuracy browser GPS/Wi-Fi.
 * 2. If unavailable or timed out (common on desktops/laptops even when permitted),
 *    retry with standard accuracy (`enableHighAccuracy: false`).
 * 3. If the browser site permission IS granted yet the OS returns code 1
 *    (Windows/macOS system Location Services turned off) or returns unavailable/timeout,
 *    fall back to approximate HTTPS IP geolocation instead of falsely reporting denied.
 */
export async function detectLiveLocation() {
  let lastError = null;
  let osBlocked = false;

  if (typeof navigator !== "undefined" && navigator.geolocation) {
    try {
      const pos = await requestBrowserPosition({
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 60000
      });
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const label = await reverseGeocode(lat, lng);
      return { lat, lng, label, approximate: false };
    } catch (err) {
      lastError = err;
      const permState = await getBrowserPermissionState();

      if (isUserDeniedError(err, permState)) {
        const denied = new Error("Location permission denied in browser settings.");
        denied.code = "PERMISSION_DENIED";
        throw denied;
      }

      if (err?.code === 1) {
        // Site permission is allowed, so code 1 came from the OS/system location service.
        osBlocked = true;
      } else {
        // Desktop browsers often fail high-accuracy lookup even with permission granted;
        // retry with standard network/Wi-Fi accuracy.
        try {
          const pos = await requestBrowserPosition({
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 300000
          });
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          const label = await reverseGeocode(lat, lng);
          return { lat, lng, label, approximate: false };
        } catch (retryErr) {
          lastError = retryErr;
          const retryPermState = await getBrowserPermissionState();
          if (isUserDeniedError(retryErr, retryPermState)) {
            const denied = new Error("Location permission denied in browser settings.");
            denied.code = "PERMISSION_DENIED";
            throw denied;
          }
          if (retryErr?.code === 1) osBlocked = true;
        }
      }
    }
  }

  // Site permission wasn't denied, yet OS location service returned blocked/unavailable/timeout:
  // use IP-based geolocation so the user still gets a working live location fix.
  const ipFallback = await fetchApproximateIpLocation();
  if (ipFallback) {
    return osBlocked ? { ...ipFallback, osBlocked: true } : ipFallback;
  }

  const failure = new Error(
    osBlocked
      ? "Device/OS location service is turned off even though browser access is allowed. Enable Location Services in your system settings, or search an address / click on the map."
      : lastError?.code === 3
        ? "Location request timed out. Search an address or click on the map."
        : "Unable to detect live location automatically. Search an address or drop a pin on the map."
  );
  failure.code = osBlocked ? "OS_BLOCKED" : lastError?.code === 3 ? "TIMEOUT" : "UNAVAILABLE";
  throw failure;
}
