import { getCurrentCustomer } from "../api.js";

export default function ViewTabs({ view, onChange }) {
  const customer = getCurrentCustomer();
  const isAdmin = customer?.role === "admin";

  return (
    <nav className="view-tabs" aria-label="Views">
      <button className={view === "shop" ? "chip active" : "chip"} onClick={() => onChange("shop")}>
        🛒 Shop
      </button>
      <button className={view === "picker" ? "chip active" : "chip"} onClick={() => onChange("picker")}>
        📦 Picker
      </button>
      {isAdmin && (
        <button className={view === "admin" ? "chip active" : "chip"} onClick={() => onChange("admin")}>
          ⚙️ Admin
        </button>
      )}
    </nav>
  );
}