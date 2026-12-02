import { useState } from "react";
import { api, logout } from "../api.js";
import "./RoleLoginPage.css";

const PORTAL_META = {
  user: {
    icon: "👤",
    title: "User Login",
    subtitle: "Sign in to shop, track your 10-minute orders, and save your delivery details.",
    allowSignUp: true,
    allowedRoles: ["customer", "delivery", "manager", "admin"],
    targetView: "shop"
  },
  delivery: {
    icon: "🚚",
    title: "Delivery Person Login",
    subtitle: "Sign in with your Delivery Partner account assigned by the store owner.",
    allowSignUp: false,
    allowedRoles: ["delivery", "admin"],
    targetView: "delivery"
  },
  manager: {
    icon: "🏬",
    title: "Store Manager Login",
    subtitle: "Sign in with your Store Manager account to pick, pack, and manage store orders.",
    allowSignUp: false,
    allowedRoles: ["manager", "admin"],
    targetView: "manager"
  }
};

export default function RoleLoginPage({ portal = "user", onPortalChange, onLoginSuccess }) {
  const meta = PORTAL_META[portal] || PORTAL_META.user;
  const [mode, setMode] = useState("login");
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    password: ""
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isSignUp = meta.allowSignUp && mode === "register";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const res = isSignUp
        ? await api.register(formData)
        : await api.login(formData.email, formData.password);

      const userRole = res.customer?.role || "customer";
      if (!meta.allowedRoles.includes(userRole)) {
        logout();
        setError(
          `This account has role "${userRole}". Please use a ${
            portal === "delivery" ? "Delivery Person" : "Store Manager"
          } account.`
        );
        return;
      }

      const nextView = userRole === "admin" && portal === "user" ? "admin" : meta.targetView;
      onLoginSuccess(res.customer, nextView);
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="role-login-page">
      <div className="role-login-card">
        <div className="portal-switcher" role="tablist" aria-label="Login Portals">
          <button
            type="button"
            className={portal === "user" ? "active" : ""}
            onClick={() => { setError(""); onPortalChange("login-user"); }}
          >
            👤 User Login
          </button>
          <button
            type="button"
            className={portal === "delivery" ? "active" : ""}
            onClick={() => { setError(""); setMode("login"); onPortalChange("login-delivery"); }}
          >
            🚚 Delivery Login
          </button>
          <button
            type="button"
            className={portal === "manager" ? "active" : ""}
            onClick={() => { setError(""); setMode("login"); onPortalChange("login-manager"); }}
          >
            🏬 Manager Login
          </button>
        </div>

        <div className="role-login-header">
          <span className="role-login-icon">{meta.icon}</span>
          <h1>{meta.title}</h1>
          <p>{meta.subtitle}</p>
        </div>

        {meta.allowSignUp && (
          <div className="role-auth-tabs">
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => { setError(""); setMode("login"); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === "register" ? "active" : ""}
              onClick={() => { setError(""); setMode("register"); }}
            >
              Create Account
            </button>
          </div>
        )}

        {error && <div className="role-login-error">{error}</div>}

        <form className="role-login-form" onSubmit={handleSubmit}>
          {isSignUp && (
            <>
              <label>
                <span>Full Name *</span>
                <input
                  type="text"
                  placeholder="e.g. Alex Martin"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </label>

              <label>
                <span>Mobile Number *</span>
                <input
                  type="tel"
                  placeholder="e.g. +33 6 12 34 56 78"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  required
                />
              </label>

              <label>
                <span>Address *</span>
                <input
                  type="text"
                  placeholder="e.g. 12 Rue de la Roquette, Paris"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  required
                />
              </label>
            </>
          )}

          <label>
            <span>Email *</span>
            <input
              type="email"
              placeholder="name@example.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
            />
          </label>

          <label>
            <span>Password *</span>
            <input
              type="password"
              placeholder={isSignUp ? "Minimum 8 characters" : "Enter password"}
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              required
            />
          </label>

          <button type="submit" className="role-login-submit" disabled={submitting}>
            {submitting
              ? "Please wait…"
              : isSignUp
                ? "Create User Account"
                : `Sign In as ${portal === "delivery" ? "Delivery Person" : portal === "manager" ? "Store Manager" : "User"}`}
          </button>
        </form>
      </div>
    </div>
  );
}
