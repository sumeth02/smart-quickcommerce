import { useCallback, useEffect, useState } from "react";

const PATH_TO_VIEW = {
  "/": "shop",
  "/shop": "shop",
  "/login": "login-user",
  "/register": "register-user",
  "/delivery/login": "login-delivery",
  "/delivery": "delivery",
  "/manager/login": "login-manager",
  "/manager": "manager",
  "/picker": "manager",
  "/admin": "admin"
};

const VIEW_TO_PATH = {
  shop: "/",
  "login-user": "/login",
  "register-user": "/register",
  "login-delivery": "/delivery/login",
  delivery: "/delivery",
  "login-manager": "/manager/login",
  manager: "/manager",
  admin: "/admin"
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

function readRouteFromLocation() {
  const path = normalizePath(window.location.pathname);
  const view = PATH_TO_VIEW[path] || "shop";
  const params = new URLSearchParams(window.location.search);
  const rawOrder = params.get("order");
  const parsedOrder = rawOrder ? Number(rawOrder) : null;

  return {
    view,
    category: params.get("category") || "All",
    cartOpen: params.get("cart") === "open",
    trackingId: params.get("orders") === "list" ? "list" : Number.isInteger(parsedOrder) && parsedOrder > 0 ? parsedOrder : null
  };
}

function buildUrl(view, { category = "All", cartOpen = false, trackingId = null } = {}) {
  const basePath = VIEW_TO_PATH[view] || "/";
  if (view !== "shop") return basePath;

  const params = new URLSearchParams();
  if (category && category !== "All") params.set("category", category);
  if (cartOpen) params.set("cart", "open");
  if (trackingId === "list") params.set("orders", "list");
  else if (trackingId) params.set("order", String(trackingId));

  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export default function useRoute() {
  const [route, setRoute] = useState(readRouteFromLocation);

  useEffect(() => {
    document.title = VIEW_TITLES[route.view] || "QuickBasket";
  }, [route.view]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(readRouteFromLocation());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((nextView, options = {}) => {
    const {
      replace = false,
      category = "All",
      cartOpen = false,
      trackingId = null
    } = options;

    const nextState = {
      view: nextView,
      category: nextView === "shop" ? category : "All",
      cartOpen: nextView === "shop" ? Boolean(cartOpen) : false,
      trackingId: nextView === "shop" ? trackingId : null
    };

    const nextUrl = buildUrl(nextView, nextState);
    const currentUrl = `${normalizePath(window.location.pathname)}${window.location.search}`;

    if (nextUrl !== currentUrl) {
      if (replace) window.history.replaceState({}, "", nextUrl);
      else window.history.pushState({}, "", nextUrl);
    }

    setRoute(nextState);
  }, []);

  return { route, navigate };
}
