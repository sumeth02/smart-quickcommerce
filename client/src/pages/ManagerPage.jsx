import { useState } from "react";
import PickerPage from "./PickerPage.jsx";
import ProductManager from "../components/ProductManager.jsx";
import { getCurrentCustomer } from "../api.js";
import "./AdminPage.css";

export default function ManagerPage({ onProductsChanged } = {}) {
  const [tab, setTab] = useState("orders");
  const currentUser = getCurrentCustomer();

  return (
    <div className="admin-page">
      <div className="admin-header">
        <h1>🏬 Store Manager Workspace</h1>
        <p>
          Signed in as <strong>{currentUser?.name}</strong> · Pick &amp; pack customer orders or add &amp; manage store products.
        </p>
      </div>

      <div className="manager-tabs" role="tablist" aria-label="Store Manager Sections">
        <button
          type="button"
          className={tab === "orders" ? "chip active" : "chip"}
          onClick={() => setTab("orders")}
        >
          📦 Pick &amp; Pack Orders
        </button>
        <button
          type="button"
          className={tab === "products" ? "chip active" : "chip"}
          onClick={() => setTab("products")}
        >
          🛍️ Add &amp; Manage Products
        </button>
      </div>

      {tab === "orders" ? (
        <PickerPage />
      ) : (
        <ProductManager onProductsChanged={onProductsChanged} />
      )}
    </div>
  );
}
