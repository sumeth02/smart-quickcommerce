import { useCallback, useEffect, useRef, useState } from "react";

const PATH_TO_BASE = {
  "/": { view: "shop" },
  "/shop": { view: "shop" },
  "/cart": { view: "shop", cartOpen: true },
  "/map": { view: "shop", mapOpen: true },
  "/orders": { view: "shop", trackingId: "list" },
  "/login": { view: "login-user" },
  "/register": { view: "register-user" },
  "/delivery/login": { view: "login-delivery" },
  "/delivery": { view: "delivery" },
  "/manager/login": { view: "login-manager" },
  "/manager": { view: "manager", managerTab: "orders" },
  "/manager/orders": { view: "manager", managerTab: "orders" },
  "/manager/products": { view: "manager", managerTab: "products" },
  "/picker": { view: "manager", managerTab: "orders" },
  "/admin": { view: "admin", adminTab: "users" },
  "/admin/users": { view: "admin", adminTab: "users" },
  "/admin/products": { view: "admin", adminTab: "products" }
};

const VIEW_TITLES = {
  shop: "QuickBasket · Shop",
  "login-user": "QuickBasket · User Login",
  "register-user": "QuickBasket · Create Account",
  "login-delivery": "QuickBasket · Delivery Login",
  delivery: "QuickBasket · Delivery Dashboard",
  "login-manager": "QuickBasket · Store Manager Login",
  manager: "QuickBasket · Store Manager",
  admin: "QuickBasket · Admin Panel"
};

const PAYMENT_METHODS = new Set(["card", "wallet", "cash_on_delivery"]);
const DELIVERY_TABS = new Set(["all", "available", "active"]);

function normalizePath(pathname) {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

function parsePositiveInt(raw) {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function readLegacyLocFromParams(params) {
  if (!params.has("lat") || !params.has("lng")) return null;
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  const rawLabel = params.get("loc");
  return {
    label: rawLabel && rawLabel.trim() ? rawLabel.trim() : `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6))
  };
}

function readRouteFromLocation() {
  const path = normalizePath(window.location.pathname);
  const params = new URLSearchParams(window.location.search);

  let base = PATH_TO_BASE[path];
  if (!base) {
    const orderMatch = path.match(/^\/orders\/(\d+)$/);
    if (orderMatch) {
      base = { view: "shop", trackingId: Number(orderMatch[1]) };
    } else {
      base = { view: "shop" };
    }
  }

  const view = base.view;
  const trackingId =
    base.trackingId ??
    (params.get("orders") === "list" ? "list" : parsePositiveInt(params.get("order")));

  const tabParam = params.get("tab");
  const rawPay = params.get("pay");
  const rawDeliveryTab = params.get("tab") || params.get("dtab");
  const qParam = params.get("q") || "";
  const mapOpen = Boolean(base.mapOpen || params.get("map") === "open");
  const cartOpen = Boolean(base.cartOpen || params.get("cart") === "open");

  const managerTab = base.managerTab || (tabParam === "products" ? "products" : "orders");
  const adminTab = base.adminTab || (tabParam === "products" ? "products" : "users");

  return {
    view,
    category: view === "shop" ? (params.get("category") || "All") : "All",
    search: view === "shop" && !mapOpen ? qParam : "",
    cartOpen,
    mapOpen,
    trackingId,
    legacyLoc: readLegacyLocFromParams(params),
    pay: PAYMENT_METHODS.has(rawPay) ? rawPay : "card",
    mapQ: view === "shop" && mapOpen ? (params.get("mapQ") || qParam) : "",
    managerTab,
    storeFilter: params.get("store") || "all",
    packOrderId: parsePositiveInt(params.get("pack")),
    adminTab,
    userSearch: view === "admin" && adminTab === "users" ? (params.get("usearch") || qParam) : "",
    editUserId: view === "admin" && adminTab === "users" ? parsePositiveInt(params.get("edit") || params.get("editUser")) : null,
    prodSearch:
      (view === "manager" && managerTab === "products") || (view === "admin" && adminTab === "products")
        ? (params.get("psearch") || qParam)
        : "",
    prodCategory:
      (view === "manager" && managerTab === "products") || (view === "admin" && adminTab === "products")
        ? (params.get("category") || params.get("pcat") || "All")
        : "All",
    editProductId:
      (view === "manager" && managerTab === "products") || (view === "admin" && adminTab === "products")
        ? parsePositiveInt(params.get("edit") || params.get("editProduct"))
        : null,
    riderId: view === "delivery" ? (params.get("rider") || "") : "",
    deliveryTab: view === "delivery" && DELIVERY_TABS.has(rawDeliveryTab) ? rawDeliveryTab : "all"
  };
}

function appendProductManagerParams(params, state) {
  if (state.prodSearch && state.prodSearch.trim()) params.set("q", state.prodSearch);
  if (state.prodCategory && state.prodCategory !== "All") params.set("category", state.prodCategory);
  if (state.editProductId) params.set("edit", String(state.editProductId));
}

function buildUrl(state) {
  const {
    view = "shop",
    category = "All",
    search = "",
    cartOpen = false,
    mapOpen = false,
    trackingId = null,
    pay = "card",
    mapQ = "",
    managerTab = "orders",
    storeFilter = "all",
    packOrderId = null,
    adminTab = "users",
    userSearch = "",
    editUserId = null,
    riderId = "",
    deliveryTab = "all"
  } = state;

  if (view === "login-user") return "/login";
  if (view === "register-user") return "/register";
  if (view === "login-delivery") return "/delivery/login";
  if (view === "login-manager") return "/manager/login";

  if (view === "delivery") {
    const params = new URLSearchParams();
    if (deliveryTab && deliveryTab !== "all") params.set("tab", deliveryTab);
    if (riderId) params.set("rider", String(riderId));
    const qs = params.toString();
    return qs ? `/delivery?${qs}` : "/delivery";
  }

  if (view === "manager") {
    const path = managerTab === "products" ? "/manager/products" : "/manager/orders";
    const params = new URLSearchParams();
    if (managerTab === "products") {
      appendProductManagerParams(params, state);
    } else {
      if (storeFilter && storeFilter !== "all") params.set("store", String(storeFilter));
      if (packOrderId) params.set("pack", String(packOrderId));
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }

  if (view === "admin") {
    const path = adminTab === "products" ? "/admin/products" : "/admin/users";
    const params = new URLSearchParams();
    if (adminTab === "products") {
      appendProductManagerParams(params, state);
    } else {
      if (userSearch && userSearch.trim()) params.set("q", userSearch);
      if (editUserId) params.set("edit", String(editUserId));
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }

  // Shop view — clean homepage URL `/` with no location coordinate clutter
  if (trackingId === "list") return "/orders";
  if (trackingId) return `/orders/${trackingId}`;

  if (cartOpen) {
    const params = new URLSearchParams();
    if (pay && pay !== "card" && PAYMENT_METHODS.has(pay)) params.set("pay", pay);
    const qs = params.toString();
    return qs ? `/cart?${qs}` : "/cart";
  }

  if (mapOpen) {
    const params = new URLSearchParams();
    if (mapQ && mapQ.trim()) params.set("q", mapQ.trim());
    const qs = params.toString();
    return qs ? `/map?${qs}` : "/map";
  }

  const params = new URLSearchParams();
  if (category && category !== "All") params.set("category", category);
  if (search && search.trim()) params.set("q", search);
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

function writeHistory(url, replace) {
  try {
    const currentUrl = `${normalizePath(window.location.pathname)}${window.location.search}`;
    if (url === currentUrl) return;
    if (replace) window.history.replaceState({}, "", url);
    else window.history.pushState({}, "", url);
  } catch {
    /* ignore browser history rate-limit / sandbox errors */
  }
}

export default function useRoute() {
  const [route, setRoute] = useState(readRouteFromLocation);
  const routeRef = useRef(route);
  routeRef.current = route;
  const pendingUrlRef = useRef(null);
  const flushTimerRef = useRef(null);

  const flushPendingHistory = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    if (pendingUrlRef.current) {
      writeHistory(pendingUrlRef.current, true);
      pendingUrlRef.current = null;
    }
  }, []);

  // Immediately clean up any legacy ?loc=...&lat=...&lng=... query strings on load
  useEffect(() => {
    if (window.location.search.includes("lat=") || window.location.search.includes("draftLat=")) {
      writeHistory(buildUrl(routeRef.current), true);
    }
  }, []);

  useEffect(() => {
    const subTitle =
      route.view === "shop" && route.trackingId === "list"
        ? "QuickBasket · My Orders"
        : route.view === "shop" && route.trackingId
          ? `QuickBasket · Order #${route.trackingId}`
          : route.view === "shop" && route.cartOpen
            ? "QuickBasket · Cart"
            : route.view === "shop" && route.mapOpen
              ? route.mapQ.trim()
                ? `QuickBasket · Map: ${route.mapQ.trim()}`
                : "QuickBasket · Delivery Map"
              : route.view === "manager" && route.managerTab === "products"
                ? "QuickBasket · Manager Products"
                : route.view === "admin" && route.adminTab === "products"
                  ? "QuickBasket · Admin Products"
                  : route.view === "shop" && route.search.trim()
                    ? `QuickBasket · Search: ${route.search.trim()}`
                    : VIEW_TITLES[route.view] || "QuickBasket";
    document.title = subTitle;
  }, [route.view, route.trackingId, route.cartOpen, route.mapOpen, route.mapQ, route.search, route.managerTab, route.adminTab]);

  useEffect(() => {
    const onPopState = () => {
      flushPendingHistory();
      const parsed = readRouteFromLocation();
      routeRef.current = parsed;
      setRoute(parsed);
    };
    const onBeforeUnload = () => flushPendingHistory();
    window.addEventListener("popstate", onPopState);
    window.addEventListener("pagehide", onBeforeUnload);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pagehide", onBeforeUnload);
      window.removeEventListener("beforeunload", onBeforeUnload);
      flushPendingHistory();
    };
  }, [flushPendingHistory]);

  const commit = useCallback(
    (nextState, { replace = false, debounce = false } = {}) => {
      const nextUrl = buildUrl(nextState);
      if (debounce && replace) {
        pendingUrlRef.current = nextUrl;
        if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
        flushTimerRef.current = setTimeout(() => {
          flushTimerRef.current = null;
          if (pendingUrlRef.current) {
            writeHistory(pendingUrlRef.current, true);
            pendingUrlRef.current = null;
          }
        }, 120);
      } else {
        if (flushTimerRef.current) {
          clearTimeout(flushTimerRef.current);
          flushTimerRef.current = null;
        }
        pendingUrlRef.current = null;
        writeHistory(nextUrl, replace);
      }
      routeRef.current = nextState;
      setRoute(nextState);
    },
    []
  );

  const updateRoute = useCallback(
    (patch, options = {}) => {
      const prev = routeRef.current;
      const nextState = { ...prev, ...patch };
      commit(nextState, options);
    },
    [commit]
  );

  const navigate = useCallback(
    (nextView, options = {}) => {
      const { replace = false, debounce = false, ...rest } = options;
      const prev = routeRef.current;
      const nextState = {
        ...prev,
        ...rest,
        view: nextView,
        category: nextView === "shop" ? (rest.category ?? prev.category ?? "All") : "All",
        search: nextView === "shop" ? (rest.search ?? prev.search ?? "") : "",
        cartOpen: nextView === "shop" ? Boolean(rest.cartOpen ?? false) : false,
        mapOpen: nextView === "shop" ? Boolean(rest.mapOpen ?? false) : false,
        trackingId: nextView === "shop" ? (rest.trackingId ?? null) : null,
        mapQ: nextView === "shop" && rest.mapOpen ? (rest.mapQ ?? prev.mapQ ?? "") : ""
      };
      commit(nextState, { replace, debounce });
    },
    [commit]
  );

  return { route, navigate, updateRoute };
}
