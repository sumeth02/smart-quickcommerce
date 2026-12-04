import { Link } from "react-router-dom";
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
      <Link to="/pickers" className="chip">👥 Pickers</Link>
      {isAdmin && (
        <button className={view === "admin" ? "chip active" : "chip"} onClick={() => onChange("admin")}>
          ⚙️ Admin
        </button>
      )}
    </nav>
  );
}