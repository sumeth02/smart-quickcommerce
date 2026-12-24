import { useEffect, useMemo, useState } from "react";
import { api, getCurrentCustomer, getCustomerId, logout } from "./api.js";
import Header from "./components/Header.jsx";
import ProductGrid from "./components/ProductGrid.jsx";
import CartPanel from "./components/CartPanel.jsx";
import OrderTracking from "./components/OrderTracking.jsx";
import LocationMapModal from "./components/LocationMapModal.jsx";
import ViewTabs from "./components/ViewTabs.jsx";
import PickerPage from "./pages/PickerPage.jsx";
import AdminPage from "./pages/AdminPage.jsx";
import DeliveryPage from "./pages/DeliveryPage.jsx";
import RoleLoginPage from "./pages/RoleLoginPage.jsx";
import Footer from "./components/Footer.jsx";
import useRoute from "./hooks/useRoute.js";

export const LOCATIONS = [
  { label: "La Défense", lat: 48.8925, lng: 2.2365 },
  { label: "Bastille", lat: 48.8566, lng: 2.3735 },
  { label: "Montparnasse", lat: 48.8437, lng: 2.3245 }
];

function getInitialLocation() {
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

export default function App() {
  const customerId = useMemo(getCustomerId, []);
  const [location, setLocationState] = useState(getInitialLocation);
  const [mapOpen, setMapOpen] = useState(false);

  const setLocation = (nextLoc) => {
    if (!nextLoc) return;
    setLocationState(nextLoc);
    try {
      localStorage.setItem("sqgs.location", JSON.stringify(nextLoc));
    } catch {
      /* ignore storage errors */
    }
  };
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState({}); // productId -> quantity
  const { route, navigate } = useRoute();
  const { view, category, cartOpen, trackingId } = route;
  const [currentUser, setCurrentUser] = useState(getCurrentCustomer);

  const setView = (nextView, options = {}) => navigate(nextView, options);
  const setShopState = (patch) => navigate("shop", { category, cartOpen, trackingId, ...patch });
  const handleGoHome = () => {
    setSearch("");
    navigate("shop", { category: "All", cartOpen: false, trackingId: null });
  };

  const handleRoleLoginSuccess = (customer, nextView) => {
    setCurrentUser(customer);
    navigate(nextView);
  };

  const handleLogout = () => {
    logout();
    setCurrentUser(null);
    navigate("shop");
  };

  const loadCatalog = () => {
    setCatalogError("");
    api
      .catalog(location)
      .then(setCatalog)
      .catch((err) => {
        setCatalog(null);
        setCatalogError(err.message);
      });
  };

  useEffect(loadCatalog, [location]);
  useEffect(() => {
    if (view === "shop") loadCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  useEffect(() => setCart({}), [catalog?.store?.id]); // a cart belongs to one dark store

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
    setShopState({ cartOpen: false, trackingId: order.id });
    loadCatalog(); // stock changed
  };

  if (view === "login-user" || view === "register-user" || view === "login-delivery" || view === "login-manager") {
    const portal = view === "register-user" ? "user" : view.replace("login-", "");
    const mode = view === "register-user" ? "register" : "login";
    return (
      <div className="app">
        <ViewTabs view={view} onChange={setView} user={currentUser} onLogout={handleLogout} />
        <RoleLoginPage
          portal={portal}
          mode={mode}
          onPortalChange={setView}
          onLoginSuccess={handleRoleLoginSuccess}
        />
        <Footer />
      </div>
    );
  }

  if (view === "manager" || view === "picker") {
    const canManage = currentUser?.role === "manager" || currentUser?.role === "admin";
    return (
      <div className="app">
        <ViewTabs view={canManage ? "manager" : "login-manager"} onChange={setView} user={currentUser} onLogout={handleLogout} />
        {canManage ? (
          <PickerPage />
        ) : (
          <RoleLoginPage portal="manager" onPortalChange={setView} onLoginSuccess={handleRoleLoginSuccess} />
        )}
        <Footer />
      </div>
    );
  }

  if (view === "delivery") {
    const canDeliver = currentUser?.role === "delivery" || currentUser?.role === "admin";
    return (
      <div className="app">
        <ViewTabs view={canDeliver ? "delivery" : "login-delivery"} onChange={setView} user={currentUser} onLogout={handleLogout} />
        {canDeliver ? (
          <DeliveryPage />
        ) : (
          <RoleLoginPage portal="delivery" onPortalChange={setView} onLoginSuccess={handleRoleLoginSuccess} />
        )}
        <Footer />
      </div>
    );
  }

  if (view === "admin") {
    const isAdmin = currentUser?.role === "admin";
    return (
      <div className="app">
        <Header
          location={location}
          locations={LOCATIONS}
          onLocationChange={setLocation}
          store={catalog?.store}
          search={search}
          onSearch={setSearch}
          cartCount={cartCount}
          cartTotal={cartTotal}
          onOpenCart={() => setShopState({ cartOpen: true, trackingId: null })}
          onOpenOrders={() => setShopState({ trackingId: "list", cartOpen: false })}
          onGoHome={handleGoHome}
          onOpenMap={() => setMapOpen(true)}
        />
        <ViewTabs view={view} onChange={setView} user={currentUser} onLogout={handleLogout} />
        {isAdmin ? (
          <AdminPage onProductsChanged={loadCatalog} />
        ) : (
          <RoleLoginPage portal="user" onPortalChange={setView} onLoginSuccess={handleRoleLoginSuccess} />
        )}
        {mapOpen && (
          <LocationMapModal
            initialLocation={location}
            presets={LOCATIONS}
            onSelectLocation={setLocation}
            onClose={() => setMapOpen(false)}
          />
        )}
        <Footer />
      </div>
    );
  }
  
  return (
    <div className="app">
      <Header
        location={location}
        locations={LOCATIONS}
        onLocationChange={setLocation}
        store={catalog?.store}
        search={search}
        onSearch={setSearch}
        cartCount={cartCount}
        cartTotal={cartTotal}
        onOpenCart={() => setShopState({ cartOpen: true, trackingId: null })}
        onOpenOrders={() => setShopState({ trackingId: "list", cartOpen: false })}
        onGoHome={handleGoHome}
        onOpenMap={() => setMapOpen(true)}
      />
      <ViewTabs view={view} onChange={setView} user={currentUser} onLogout={handleLogout} />
      <main className="main">
        {catalogError ? (
          <div className="empty-state">
            <span className="empty-emoji">📍</span>
            <h2>We don't deliver to {location.label} yet</h2>
            <p>{catalogError}. Open the map to pick a spot inside our 3 km Paris delivery zones or switch to a dark store hub.</p>
            <div className="empty-actions">
              <button type="button" className="cart-btn" onClick={() => setMapOpen(true)}>
                🗺️ Open Map &amp; Pick Location
              </button>
              <button type="button" className="ghost" onClick={() => setLocation(LOCATIONS[1])}>
                ⚡ Switch to Bastille Hub
              </button>
            </div>
          </div>
        ) : !catalog ? (
          <div className="empty-state"><p>Loading nearby store…</p></div>
        ) : (
          <>
            <section className="hero">
              <div>
                <p className="hero-kicker">⚡ QuickCommerce by QuickBasket</p>
                <h1>Groceries & essentials in <span>10 minutes</span></h1>
                <p className="hero-sub">From {catalog.store.name} · Direct to your doorstep</p>
              </div>
              <div className="hero-badges-group">
                <div className="hero-badge">⚡ {catalog.store.distanceKm ?? "–"} km away</div>
                <div className="hero-badge highlight">🎉 Free delivery above €30</div>
              </div>
            </section>

            {/* Zepto-style Category / Deals Quick Highlights */}
            <div className="zepto-perks-bar">
              <div className="perk-item">
                <span className="perk-icon">⏱️</span>
                <div>
                  <strong>Superfast Delivery</strong>
                  <small>Under 10-15 mins</small>
                </div>
              </div>
              <div className="perk-item">
                <span className="perk-icon">🏷️</span>
                <div>
                  <strong>Best Prices & Offers</strong>
                  <small>Pocket-friendly deals</small>
                </div>
              </div>
              <div className="perk-item">
                <span className="perk-icon">🥬</span>
                <div>
                  <strong>Fresh & Handpicked</strong>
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
          initialLocation={location}
          presets={LOCATIONS}
          onSelectLocation={setLocation}
          onClose={() => setMapOpen(false)}
        />
      )}
      <Footer />
    </div>
  );
}
