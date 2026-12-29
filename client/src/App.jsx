import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, getCurrentCustomer, getCustomerId, logout } from "./api.js";
import Header from "./components/Header.jsx";
import ProductGrid from "./components/ProductGrid.jsx";
import CartPanel from "./components/CartPanel.jsx";
import OrderTracking from "./components/OrderTracking.jsx";
import LocationMapModal from "./components/LocationMapModal.jsx";
import ForcePasswordModal from "./components/ForcePasswordModal.jsx";
import AdminPage from "./pages/AdminPage.jsx";
import DeliveryPage from "./pages/DeliveryPage.jsx";
import ManagerPage from "./pages/ManagerPage.jsx";
import RoleLoginPage from "./pages/RoleLoginPage.jsx";
import Footer from "./components/Footer.jsx";
import useRoute from "./hooks/useRoute.js";
import logoImg from "./assets/logo.png";
import { IconBolt, IconClock, IconLeaf, IconMap, IconMapPin, IconSettings, IconStore, IconTag, IconTruck, IconUser } from "./components/Icons.jsx";

export const LOCATIONS = [
  { label: "La Défense", lat: 48.8925, lng: 2.2365 },
  { label: "Bastille", lat: 48.8566, lng: 2.3735 },
  { label: "Montparnasse", lat: 48.8437, lng: 2.3245 }
];

function getStoredLocation() {
  try {
    const saved = JSON.parse(localStorage.getItem("sqgs.location") || "null");
    if (saved && typeof saved.label === "string" && Number.isFinite(saved.lat) && Number.isFinite(saved.lng)) {
      return saved;
    }
  } catch {
    /* ignore storage errors */
  }
  return LOCATIONS[1];
}

function getInitialCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("sqgs.cart") || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

const ROLE_META = {
  delivery: { label: "Delivery Partner", Icon: IconTruck },
  manager: { label: "Store Manager", Icon: IconStore },
  admin: { label: "Store Admin", Icon: IconSettings }
};

function RoleHeader({ onGoHome, roleBadge, user, onLogout }) {
  const handleBrandClick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onGoHome();
  };

  const roleInfo = ROLE_META[user?.role];
  const RoleIcon = roleInfo?.Icon;

  return (
    <header className="role-header">
      <a href="/" className="brand" onClick={handleBrandClick} aria-label="ViteMart Home">
        <img src={logoImg} alt="ViteMart" className="logo" width="42" height="42" />
        <div>
          <strong>ViteMart</strong>
          <small>{roleBadge || "10-minute grocery delivery"}</small>
        </div>
      </a>

      <div className="role-header-right">
        {user ? (
          <>
            <span className="role-pill inline-icon-text">
              {RoleIcon && <RoleIcon size={14} />}
              {roleInfo?.label || user.role}
            </span>
            <button type="button" className="ghost inline-icon-text" onClick={onLogout}>
              <IconUser size={15} />
              <span>{user.name} · Log out</span>
            </button>
          </>
        ) : (
          <button type="button" className="ghost" onClick={onGoHome}>
            ← Back to Shop
          </button>
        )}
      </div>
    </header>
  );
}

export default function App() {
  const { route, navigate, updateRoute } = useRoute();
  const { view, category, search, cartOpen, mapOpen, trackingId } = route;

  const [location, setLocationState] = useState(() => route.legacyLoc || getStoredLocation());
  const [mapDraft, setMapDraft] = useState(null);
  const [mapInitError, setMapInitError] = useState("");

  const setLocation = useCallback((nextLoc) => {
    if (!nextLoc) return;
    const cleanLoc = { label: nextLoc.label, lat: nextLoc.lat, lng: nextLoc.lng };
    setLocationState(cleanLoc);
    try {
      localStorage.setItem("sqgs.location", JSON.stringify(cleanLoc));
    } catch {
      /* ignore storage errors */
    }
  }, []);

  // Persist any legacy ?loc=...&lat=...&lng=... link into localStorage once
  useEffect(() => {
    if (!route.legacyLoc) return;
    setLocation(route.legacyLoc);
  }, [route.legacyLoc, setLocation]);

  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  const [cart, setCart] = useState(getInitialCart); // productId -> quantity
  const prevStoreIdRef = useRef(undefined);
  const [currentUser, setCurrentUser] = useState(getCurrentCustomer);

  useEffect(() => {
    try {
      localStorage.setItem("sqgs.cart", JSON.stringify(cart));
    } catch {
      /* ignore storage errors */
    }
  }, [cart]);

  // Recompute customerId whenever user logs in or logs out.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const customerId = useMemo(getCustomerId, [currentUser?.id]);
  const role = currentUser?.role;

  const setView = (nextView, options = {}) => navigate(nextView, options);
  const setShopState = (patch, options = {}) => updateRoute({ view: "shop", ...patch }, options);

  const getRoleHomeView = useCallback((userRole) => {
    if (userRole === "delivery") return "delivery";
    if (userRole === "manager") return "manager";
    if (userRole === "admin") return "admin";
    return "shop";
  }, []);

  const handleGoHome = () => {
    if (role === "delivery") {
      navigate("delivery", { riderId: "" });
      return;
    }
    if (role === "manager") {
      navigate("manager", { managerTab: "orders", storeFilter: "all", packOrderId: null });
      return;
    }
    if (role === "admin") {
      navigate("admin", { adminTab: "users" });
      return;
    }
    navigate("shop", { category: "All", search: "", cartOpen: false, mapOpen: false, trackingId: null });
  };

  const handleRoleLoginSuccess = (customer, nextView) => {
    setCurrentUser(customer);
    if (route.view === nextView) {
      updateRoute({ view: nextView }, { replace: true });
    } else {
      navigate(nextView);
    }
  };

  const handleLogout = () => {
    logout();
    setCurrentUser(null);
    setCart({});
    navigate("shop", { category: "All", search: "", cartOpen: false, mapOpen: false, trackingId: null });
  };

  const loadCatalog = useCallback(() => {
    setCatalogError("");
    api
      .catalog(location)
      .then(setCatalog)
      .catch((err) => {
        setCatalog(null);
        setCatalogError(err.message);
      });
  }, [location]);

  // Keep signed-in staff strictly on their own workspace route.
  useEffect(() => {
    if (role === "delivery" || role === "manager" || role === "admin") {
      const homeView = getRoleHomeView(role);
      if (view !== homeView) navigate(homeView, { replace: true });
    }
  }, [role, view, navigate, getRoleHomeView]);

  useEffect(() => {
    if ((!role || role === "customer") && view === "shop") {
      loadCatalog();
    }
  }, [role, view, loadCatalog]);

  useEffect(() => {
    const storeId = catalog?.store?.id;
    if (storeId === undefined) return;
    if (prevStoreIdRef.current !== undefined && prevStoreIdRef.current !== storeId) {
      setCart({});
    }
    prevStoreIdRef.current = storeId;
  }, [catalog?.store?.id]);

  const forcePwModal = currentUser?.mustChangePassword ? (
    <ForcePasswordModal
      user={currentUser}
      onPasswordUpdated={(updated) => setCurrentUser(updated)}
      onLogout={handleLogout}
    />
  ) : null;

  // Strict Role Isolation: Delivery Partner sees ONLY Delivery workspace.
  if (role === "delivery") {
    return (
      <div className="app">
        <RoleHeader onGoHome={handleGoHome} roleBadge="Delivery Partner Portal" user={currentUser} onLogout={handleLogout} />
        <DeliveryPage route={route} updateRoute={updateRoute} />
        <Footer />
        {forcePwModal}
      </div>
    );
  }

  // Strict Role Isolation: Store Manager sees ONLY Store Manager workspace (Picking + Add/Manage Products).
  if (role === "manager") {
    return (
      <div className="app">
        <RoleHeader onGoHome={handleGoHome} roleBadge="Store Manager Portal" user={currentUser} onLogout={handleLogout} />
        <ManagerPage onProductsChanged={loadCatalog} route={route} updateRoute={updateRoute} />
        <Footer />
        {forcePwModal}
      </div>
    );
  }

  // Strict Role Isolation: Admin sees ONLY Admin Panel (Accounts, Password Policy, Products & Inventory).
  if (role === "admin") {
    return (
      <div className="app">
        <RoleHeader onGoHome={handleGoHome} roleBadge="Admin Console" user={currentUser} onLogout={handleLogout} />
        <AdminPage onProductsChanged={loadCatalog} route={route} updateRoute={updateRoute} />
        <Footer />
        {forcePwModal}
      </div>
    );
  }

  // Login pages (accessible when not logged in as staff; never exposes "Admin Login").
  if (
    view === "login-user" ||
    view === "register-user" ||
    view === "login-delivery" ||
    view === "login-manager" ||
    view === "delivery" ||
    view === "manager" ||
    view === "admin"
  ) {
    const portal =
      view === "login-delivery" || view === "delivery"
        ? "delivery"
        : view === "login-manager" || view === "manager"
          ? "manager"
          : "user";
    const mode = view === "register-user" ? "register" : "login";

    return (
      <div className="app">
        <RoleHeader onGoHome={handleGoHome} roleBadge="Account Sign In" user={currentUser} onLogout={handleLogout} />
        <RoleLoginPage
          portal={portal}
          mode={mode}
          onPortalChange={setView}
          onLoginSuccess={handleRoleLoginSuccess}
        />
        <Footer />
        {forcePwModal}
      </div>
    );
  }

  // Guest & Customer Shop View: ONLY product showcase, cart, and customer orders (no staff/admin tabs).
  const products = catalog?.products ?? [];
  const visible = products.filter(
    (p) =>
      (category === "All" || p.category === category) &&
      p.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const changeQty = (productId, delta) =>
    setCart((prev) => {
      const product = products.find((p) => p.id === productId);
      const next = Math.max(0, Math.min((prev[productId] ?? 0) + delta, product?.stock ?? 0));
      const copy = { ...prev };
      if (next === 0) delete copy[productId];
      else copy[productId] = next;
      return copy;
    });

  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = Object.entries(cart).reduce(
    (sum, [id, qty]) => sum + (products.find((p) => p.id === Number(id))?.price ?? 0) * qty,
    0
  );

  const onOrderPlaced = (order) => {
    setCart({});
    setShopState({ cartOpen: false, mapOpen: false, trackingId: order.id });
    loadCatalog();
  };

  const openMap = (payload) => {
    if (payload && (payload.draft || payload.error !== undefined)) {
      setMapDraft(payload.draft || null);
      setMapInitError(payload.error || "");
    } else {
      setMapDraft(payload || null);
      setMapInitError("");
    }
    setShopState({
      mapOpen: true,
      cartOpen: false,
      trackingId: null,
      mapQ: ""
    });
  };

  const confirmMapLocation = (picked) => {
    setMapDraft(null);
    setMapInitError("");
    setLocation(picked);
    updateRoute({
      view: "shop",
      mapOpen: false,
      mapQ: ""
    });
  };

  const closeMap = () => {
    setMapDraft(null);
    setMapInitError("");
    updateRoute({
      view: "shop",
      mapOpen: false,
      mapQ: ""
    });
  };

  return (
    <div className="app">
      <Header
        location={location}
        locations={LOCATIONS}
        onLocationChange={setLocation}
        store={catalog?.store}
        search={search}
        onSearch={(val) => setShopState({ search: val }, { replace: true, debounce: true })}
        cartCount={cartCount}
        cartTotal={cartTotal}
        user={currentUser}
        onOpenCart={() => setShopState({ cartOpen: true, mapOpen: false, trackingId: null })}
        onOpenOrders={() => setShopState({ trackingId: "list", cartOpen: false, mapOpen: false })}
        onOpenLogin={() => setView("login-user")}
        onLogout={handleLogout}
        onGoHome={handleGoHome}
        onOpenMap={openMap}
      />

      <main className="main">
        {catalogError ? (
          <div className="empty-state">
            <span className="empty-icon"><IconMapPin size={28} /></span>
            <h2>We don't deliver to {location.label} yet</h2>
            <p>{catalogError}. Open the map to pick a spot inside our 3 km Paris delivery zones or switch to a dark store hub.</p>
            <div className="empty-actions">
              <button type="button" className="cart-btn inline-icon-text" onClick={() => openMap()}>
                <IconMap size={16} />
                <span>Open Map &amp; Pick Location</span>
              </button>
              <button type="button" className="ghost inline-icon-text" onClick={() => setLocation(LOCATIONS[1])}>
                <IconStore size={16} />
                <span>Switch to Bastille Hub</span>
              </button>
            </div>
          </div>
        ) : !catalog ? (
          <div className="empty-state"><p>Loading nearby store…</p></div>
        ) : (
          <>
            <section className="hero">
              <div>
                <p className="hero-kicker inline-icon-text">
                  <IconBolt size={13} />
                  <span>QuickCommerce by ViteMart</span>
                </p>
                <h1>Groceries &amp; essentials in <span>10 minutes</span></h1>
                <p className="hero-sub">From {catalog.store.name} · Direct to your doorstep</p>
              </div>
              <div className="hero-badges-group">
                <div className="hero-badge inline-icon-text">
                  <IconMapPin size={14} />
                  <span>{catalog.store.distanceKm ?? "–"} km away</span>
                </div>
                <div className="hero-badge highlight inline-icon-text">
                  <IconTag size={14} />
                  <span>Free delivery above €30</span>
                </div>
              </div>
            </section>

            <div className="zepto-perks-bar">
              <div className="perk-item">
                <span className="perk-icon"><IconClock size={19} /></span>
                <div>
                  <strong>Superfast Delivery</strong>
                  <small>Under 10–15 mins</small>
                </div>
              </div>
              <div className="perk-item">
                <span className="perk-icon"><IconTag size={19} /></span>
                <div>
                  <strong>Best Prices &amp; Offers</strong>
                  <small>Pocket-friendly deals</small>
                </div>
              </div>
              <div className="perk-item">
                <span className="perk-icon"><IconLeaf size={19} /></span>
                <div>
                  <strong>Fresh &amp; Handpicked</strong>
                  <small>Direct from dark stores</small>
                </div>
              </div>
            </div>

            <nav className="categories" aria-label="Categories">
              {["All", ...catalog.categories].map((c) => (
                <button
                  key={c}
                  className={c === category ? "chip active" : "chip"}
                  onClick={() => setShopState({ category: c })}
                >
                  {c}
                </button>
              ))}
            </nav>

            <ProductGrid products={visible} cart={cart} onChange={changeQty} />
          </>
        )}
      </main>

      {cartOpen && catalog && (
        <CartPanel
          cart={cart}
          products={products}
          store={catalog.store}
          location={location}
          customerId={customerId}
          paymentMethod={route.pay}
          onPaymentMethodChange={(pay) => updateRoute({ pay })}
          onChange={changeQty}
          onClose={() => setShopState({ cartOpen: false })}
          onOrderPlaced={onOrderPlaced}
        />
      )}

      {trackingId && (
        <OrderTracking
          orderId={trackingId}
          customerId={customerId}
          onSelect={(id) => setShopState({ trackingId: id, cartOpen: false })}
          onClose={() => setShopState({ trackingId: null })}
          onCancelled={loadCatalog}
        />
      )}

      {cartCount > 0 && !cartOpen && (
        <button className="floating-cart" onClick={() => setShopState({ cartOpen: true, trackingId: null })}>
          <span>{cartCount} item{cartCount > 1 ? "s" : ""} · €{cartTotal.toFixed(2)}</span>
          <strong>View cart →</strong>
        </button>
      )}
      {mapOpen && (
        <LocationMapModal
          initialLocation={mapDraft || location}
          initialError={mapInitError}
          presets={LOCATIONS}
          route={route}
          updateRoute={updateRoute}
          onSelectLocation={confirmMapLocation}
          onClose={closeMap}
        />
      )}
      <Footer />
      {forcePwModal}
    </div>
  );
}
