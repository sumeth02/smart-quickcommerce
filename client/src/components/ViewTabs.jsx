import { Link } from "react-router-dom";
import { getCurrentCustomer } from "../api.js";

export default function ViewTabs({ view, onChange, user, onLogout }) {
  const customer = user ?? getCurrentCustomer();
  const role = customer?.role;
  const isAdmin = role === "admin";
  const isManager = role === "manager" || isAdmin;
  const isDelivery = role === "delivery" || isAdmin;

  return (
    <nav className="view-tabs" aria-label="Views">
      <button className={view === "shop" ? "chip active" : "chip"} onClick={() => onChange("shop")}>
        🛒 Shop
      </button>

      <button
        className={view === "manager" || view === "login-manager" ? "chip active" : "chip"}
        onClick={() => onChange(isManager ? "manager" : "login-manager")}
      >
        🏬 Store Manager
      </button>
      <Link to="/pickers" className="chip">👥 Pickers</Link>

      <button
        className={view === "delivery" || view === "login-delivery" ? "chip active" : "chip"}
        onClick={() => onChange(isDelivery ? "delivery" : "login-delivery")}
      >
        🚚 Delivery
      </button>

      {isAdmin && (
        <button className={view === "admin" ? "chip active" : "chip"} onClick={() => onChange("admin")}>
          ⚙️ Admin
        </button>
      )}

      {!customer ? (
        <button
          className={view === "login-user" || view === "register-user" ? "chip active" : "chip"}
          onClick={() => onChange("login-user")}
        >
          🔐 Login
        </button>
      ) : (
        view !== "shop" && (
          <button
            className="chip"
            onClick={onLogout}
            title={`Signed in as ${customer.name} (${role})`}
          >
            👤 {customer.name} ({role}) · Log out
          </button>
        )
      )}
    </nav>
  );
}
