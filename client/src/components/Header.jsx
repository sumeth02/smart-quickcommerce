import { useState } from "react";
import AuthModal from "./AuthModal.jsx";
import { getCurrentCustomer, logout } from "../api.js";

export default function Header({
  location, locations, onLocationChange, store, search, onSearch,
  cartCount, cartTotal, onOpenCart, onOpenOrders, onGoHome, onOpenMap
}) {
  const [user, setUser] = useState(getCurrentCustomer);
  const [showAuth, setShowAuth] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  const handleLogout = () => {
    logout();
    setUser(null);
    window.location.reload(); // switch back to the guest cart and orders
  };

  const handleLogin = (customer) => {
    setUser(customer);
    window.location.reload(); // load this customer's orders
  };

  const useMyLocation = () => {
    setGeoError("");
    if (!navigator.geolocation) {
      setGeoError("Geolocation is unavailable in this browser. Pick your location on the map.");
      onOpenMap?.();
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onLocationChange({
          label: "Current location",
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6))
        });
      },
      (err) => {
        setLocating(false);
        const reason =
          err.code === 1
            ? "Location permission denied. Pick a spot on the map instead."
            : "Could not read GPS location. Pick a spot on the map instead.";
        setGeoError(reason);
        onOpenMap?.();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const isPreset = locations.some((l) => l.label === location.label);

  const handleBrandClick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (onGoHome) onGoHome();
    else window.location.assign("/");
  };

  return (
    <header className="header">
      <a href="/" className="brand" onClick={handleBrandClick} aria-label="QuickBasket Home">
        <span className="logo">QB</span>
        <div>
          <strong>QuickBasket</strong>
          <small>{store ? `⚡ ~10 min · ${store.name.replace("Dark Store - ", "")}` : "Finding your store…"}</small>
        </div>
      </a>

      <div className="location-group">
        <label className="location">
          <span>{locating ? "Locating…" : "Deliver to"}</span>
          <select
            value={location.label}
            onChange={(e) => {
              setGeoError("");
              if (e.target.value === "__gps") return useMyLocation();
              if (e.target.value === "__map") return onOpenMap?.();
              const preset = locations.find((l) => l.label === e.target.value);
              if (preset) onLocationChange(preset);
            }}
          >
            {locations.map((l) => (
              <option key={l.label} value={l.label}>{l.label}</option>
            ))}
            {!isPreset && <option value={location.label}>{location.label}</option>}
            <option value="__gps">📍 Use my location</option>
            <option value="__map">🗺️ Choose on map…</option>
          </select>
        </label>
        <button
          type="button"
          className="map-trigger-btn"
          onClick={() => { setGeoError(""); onOpenMap?.(); }}
          title="Open interactive map to pick delivery location"
          aria-label="Open delivery location map"
        >
          🗺️ Map
        </button>
        {geoError && <span className="geo-error-note">{geoError}</span>}
      </div>

      <input
        className="search"
        type="search"
        placeholder="Search milk, bread, eggs…"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
      />

      <div className="header-actions">
        {user ? (
          <button className="ghost" onClick={handleLogout} title="Log out">👤 {user.name} · Log out</button>
        ) : (
          <button className="ghost" onClick={() => setShowAuth(true)}>Log in</button>
        )}
        <button className="ghost" onClick={onOpenOrders}>My orders</button>
        <button className="cart-btn" onClick={onOpenCart}>
          🛒 {cartCount > 0 ? `${cartCount} · €${cartTotal.toFixed(2)}` : "Cart"}
        </button>
      </div>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} onLoginSuccess={handleLogin} />}
    </header>
  );
}
