import { useState } from "react";
import { api, logout } from "../api.js";
import { IconStore, IconTruck, IconUser } from "../components/Icons.jsx";
import "./RoleLoginPage.css";

const PORTAL_META = {
  user: {
    Icon: IconUser,
    title: "Customer Login",
    subtitle: "Sign in to browse fresh groceries, track 10-minute orders, and manage your cart.",
    allowSignUp: true,
    allowedRoles: ["customer", "admin"],
    targetView: "shop"
  },
  delivery: {
    Icon: IconTruck,
    title: "Delivery Person Login",
    subtitle: "Sign in with your Delivery Partner account to accept and deliver placed orders.",
    allowSignUp: false,
    allowedRoles: ["delivery", "admin"],
    targetView: "delivery"
  },
  manager: {
    Icon: IconStore,
    title: "Store Manager Login",
    subtitle: "Sign in with your Store Manager account to pick, pack, and manage store products.",
    allowSignUp: false,
    allowedRoles: ["manager", "admin"],
    targetView: "manager"
  }
};

export default function RoleLoginPage({ portal = "user", mode = "login", onPortalChange, onLoginSuccess }) {
  const meta = PORTAL_META[portal] || PORTAL_META.user;
  const HeaderIcon = meta.Icon;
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
        if (portal === "user" && (userRole === "delivery" || userRole === "manager")) {
          setError(
            `This account is registered as a ${
              userRole === "delivery" ? "Delivery Person" : "Store Manager"
            }. Please use the link below to sign in.`
          );
        } else {
          setError(
            `This account has role "${userRole}". Please sign in using the matching portal.`
          );
        }
        return;
      }

      // Admin email works silently on any portal (Customer, Delivery, or Store Manager).
      const nextView = userRole === "admin" ? "admin" : meta.targetView;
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
        <div className="role-login-header">
          <span className="role-login-icon"><HeaderIcon size={24} /></span>
          <h1>{meta.title}</h1>
          <p>{meta.subtitle}</p>
        </div>

        {meta.allowSignUp && (
          <div className="role-auth-tabs">
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => { setError(""); onPortalChange("login-user"); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === "register" ? "active" : ""}
              onClick={() => { setError(""); onPortalChange("register-user"); }}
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
                ? "Create Customer Account"
                : portal === "delivery"
                  ? "Sign In as Delivery Person"
                  : portal === "manager"
                    ? "Sign In as Store Manager"
                    : "Sign In"}
          </button>
        </form>

        <div className="role-login-footer">
          {portal === "user" ? (
            <>
              <p>Not a customer?</p>
              <div className="role-switch-links">
                <button
                  type="button"
                  className="role-switch-btn inline-icon-text"
                  onClick={() => { setError(""); onPortalChange("login-delivery"); }}
                >
                  <IconTruck size={15} />
                  <span>Login as Delivery Person</span>
                </button>
                <button
                  type="button"
                  className="role-switch-btn inline-icon-text"
                  onClick={() => { setError(""); onPortalChange("login-manager"); }}
                >
                  <IconStore size={15} />
                  <span>Login as Store Manager</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <p>Switch login portal</p>
              <div className="role-switch-links">
                <button
                  type="button"
                  className="role-switch-btn inline-icon-text"
                  onClick={() => { setError(""); onPortalChange("login-user"); }}
                >
                  <IconUser size={15} />
                  <span>Customer Login</span>
                </button>
                {portal === "delivery" ? (
                  <button
                    type="button"
                    className="role-switch-btn inline-icon-text"
                    onClick={() => { setError(""); onPortalChange("login-manager"); }}
                  >
                    <IconStore size={15} />
                    <span>Store Manager Login</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="role-switch-btn inline-icon-text"
                    onClick={() => { setError(""); onPortalChange("login-delivery"); }}
                  >
                    <IconTruck size={15} />
                    <span>Delivery Person Login</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
