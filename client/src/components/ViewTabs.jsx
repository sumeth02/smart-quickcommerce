import { getCurrentCustomer } from "../api.js";
import { IconCart, IconLock, IconSettings, IconStore, IconTruck, IconUser } from "./Icons.jsx";

export default function ViewTabs({ view, onChange, user, onLogout }) {
  const customer = user ?? getCurrentCustomer();
  const role = customer?.role;
  const isAdmin = role === "admin";
  const isManager = role === "manager" || isAdmin;
  const isDelivery = role === "delivery" || isAdmin;

  return (
    <nav className="view-tabs" aria-label="Views">
      <button className={view === "shop" ? "chip active inline-icon-text" : "chip inline-icon-text"} onClick={() => onChange("shop")}>
        <IconCart size={14} />
        <span>Shop</span>
      </button>

      <button
        className={view === "manager" || view === "login-manager" ? "chip active inline-icon-text" : "chip inline-icon-text"}
        onClick={() => onChange(isManager ? "manager" : "login-manager")}
      >
        <IconStore size={14} />
        <span>Store Manager</span>
      </button>

      <button
        className={view === "delivery" || view === "login-delivery" ? "chip active inline-icon-text" : "chip inline-icon-text"}
        onClick={() => onChange(isDelivery ? "delivery" : "login-delivery")}
      >
        <IconTruck size={14} />
        <span>Delivery</span>
      </button>

      {isAdmin && (
        <button className={view === "admin" ? "chip active inline-icon-text" : "chip inline-icon-text"} onClick={() => onChange("admin")}>
          <IconSettings size={14} />
          <span>Admin</span>
        </button>
      )}

      {!customer ? (
        <button
          className={view === "login-user" || view === "register-user" ? "chip active inline-icon-text" : "chip inline-icon-text"}
          onClick={() => onChange("login-user")}
        >
          <IconLock size={14} />
          <span>Login</span>
        </button>
      ) : (
        view !== "shop" && (
          <button
            className="chip inline-icon-text"
            onClick={onLogout}
            title={`Signed in as ${customer.name} (${role})`}
          >
            <IconUser size={14} />
            <span>{customer.name} ({role}) · Log out</span>
          </button>
        )
      )}
    </nav>
  );
}
