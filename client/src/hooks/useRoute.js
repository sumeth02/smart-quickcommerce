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

function normalizePath(pathname) {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

function parseLocFromParams(params) {
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  const label = params.get("loc");
  if (params.has("lat") && params.has("lng") && Number.isFinite(lat) && Number.isFinite(lng)) {
    return {
      label: label && label.trim() ? label.trim() : `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      lat,
      lng
    };
  }
  return null;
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
  const rawOrder = params.get("order");
  const parsedOrder = rawOrder ? Number(rawOrder) : null;
  const trackingId =
    base.trackingId ??
    (params.get("orders") === "list"
      ? "list"
      : Number.isInteger(parsedOrder) && parsedOrder > 0
        ? parsedOrder
        : null);

  const tabParam = params.get("tab");
  const rawPack = params.get("pack");
  const parsedPack = rawPack ? Number(rawPack) : null;

  return {
    view,
    category: params.get("category") || "All",
    search: params.get("q") || "",
    cartOpen: Boolean(base.cartOpen || params.get("cart") === "open"),
    mapOpen: Boolean(base.mapOpen || params.get("map") === "open"),
    trackingId,
    loc: parseLocFromParams(params),
    managerTab:
      base.managerTab ||
      (tabParam === "products" ? "products" : "orders"),
    storeFilter: params.get("store") || "all",
    packOrderId: Number.isInteger(parsedPack) && parsedPack > 0 ? parsedPack : null,
    adminTab:
      base.adminTab ||
      (tabParam === "products" ? "products" : "users"),
    riderId: params.get("rider") || ""
  };
}

function buildUrl(state) {
  const {
    view = "shop",
    category = "All",
    search = "",
    cartOpen = false,
    mapOpen = false,
    trackingId = null,
    loc = null,
    managerTab = "orders",
    storeFilter = "all",
    packOrderId = null,
    adminTab = "users",
    riderId = ""
  } = state;

  if (view === "login-user") return "/login";
  if (view === "register-user") return "/register";
  if (view === "login-delivery") return "/delivery/login";
  if (view === "login-manager") return "/manager/login";

  if (view === "delivery") {
    const params = new URLSearchParams();
    if (riderId) params.set("rider", String(riderId));
    const qs = params.toString();
    return qs ? `/delivery?${qs}` : "/delivery";
  }

  if (view === "manager") {
    const path = managerTab === "products" ? "/manager/products" : "/manager/orders";
    const params = new URLSearchParams();
    if (managerTab !== "products") {
      if (storeFilter && storeFilter !== "all") params.set("store", String(storeFilter));
      if (packOrderId) params.set("pack", String(packOrderId));
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }

  if (view === "admin") {
    return adminTab === "products" ? "/admin/products" : "/admin/users";
  }

  // Shop view
  let basePath = "/";
  if (trackingId === "list") basePath = "/orders";
  else if (trackingId) basePath = `/orders/${trackingId}`;
  else if (cartOpen) basePath = "/cart";
  else if (mapOpen) basePath = "/map";

  const params = new URLSearchParams();
  if (category && category !== "All") params.set("category", category);
  if (search && search.trim()) params.set("q", search);
  if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)) {
    params.set("loc", loc.label || "Selected location");
    params.set("lat", String(loc.lat));
    params.set("lng", String(loc.lng));
  }

  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export default function useRoute() {
  const [route, setRoute] = useState(readRouteFromLocation);
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    const subTitle =
      route.view === "shop" && route.trackingId === "list"
        ? "QuickBasket · My Orders"
        : route.view === "shop" && route.trackingId
          ? `QuickBasket · Order #${route.trackingId}`
          : route.view === "shop" && route.cartOpen
            ? "QuickBasket · Cart"
            : route.view === "shop" && route.mapOpen
              ? "QuickBasket · Delivery Map"
              : route.view === "manager" && route.managerTab === "products"
                ? "QuickBasket · Manager Products"
                : route.view === "admin" && route.adminTab === "products"
                  ? "QuickBasket · Admin Products"
                  : VIEW_TITLES[route.view] || "QuickBasket";
    document.title = subTitle;
  }, [route.view, route.trackingId, route.cartOpen, route.mapOpen, route.managerTab, route.adminTab]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = readRouteFromLocation();
      routeRef.current = parsed;
      setRoute(parsed);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const commit = useCallback((nextState, replace = false) => {
    const nextUrl = buildUrl(nextState);
    const currentUrl = `${normalizePath(window.location.pathname)}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      if (replace) window.history.replaceState({}, "", nextUrl);
      else window.history.pushState({}, "", nextUrl);
    }
    routeRef.current = nextState;
    setRoute(nextState);
  }, []);

  const updateRoute = useCallback(
    (patch, { replace = false } = {}) => {
      const prev = routeRef.current;
      const nextState = { ...prev, ...patch };
      commit(nextState, replace);
    },
    [commit]
  );

  const navigate = useCallback(
    (nextView, options = {}) => {
      const { replace = false, ...rest } = options;
      const prev = routeRef.current;
      const nextState = {
        ...prev,
        ...rest,
        view: nextView,
        category: nextView === "shop" ? (rest.category ?? prev.category ?? "All") : "All",
        search: nextView === "shop" ? (rest.search ?? prev.search ?? "") : "",
        cartOpen: nextView === "shop" ? Boolean(rest.cartOpen ?? false) : false,
        mapOpen: nextView === "shop" ? Boolean(rest.mapOpen ?? false) : false,
        trackingId: nextView === "shop" ? (rest.trackingId ?? null) : null
      };
      commit(nextState, replace);
    },
    [commit]
  );

  return { route, navigate, updateRoute };
}
