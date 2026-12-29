import PickerPage from "./PickerPage.jsx";
import ProductManager from "../components/ProductManager.jsx";
import { getCurrentCustomer } from "../api.js";
import { IconBag, IconBox, IconStore } from "../components/Icons.jsx";
import "./AdminPage.css";

export default function ManagerPage({ onProductsChanged, route, updateRoute } = {}) {
  const tab = route?.managerTab === "products" ? "products" : "orders";
  const currentUser = getCurrentCustomer();

  const setTab = (nextTab) => {
    updateRoute?.({ managerTab: nextTab });
  };

  return (
    <div className="admin-page">
      <div className="admin-header">
        <h1 className="inline-icon-text">
          <IconStore size={24} />
          <span>Store Manager Workspace</span>
        </h1>
        <p>
          Signed in as <strong>{currentUser?.name}</strong> · Pick &amp; pack customer orders or add &amp; manage store products.
        </p>
      </div>

      <div className="manager-tabs" role="tablist" aria-label="Store Manager Sections">
        <button
          type="button"
          className={tab === "orders" ? "chip active inline-icon-text" : "chip inline-icon-text"}
          onClick={() => setTab("orders")}
        >
          <IconBox size={15} />
          <span>Pick &amp; Pack Orders</span>
        </button>
        <button
          type="button"
          className={tab === "products" ? "chip active inline-icon-text" : "chip inline-icon-text"}
          onClick={() => setTab("products")}
        >
          <IconBag size={15} />
          <span>Add &amp; Manage Products</span>
        </button>
      </div>

      {tab === "orders" ? (
        <PickerPage route={route} updateRoute={updateRoute} />
      ) : (
        <ProductManager onProductsChanged={onProductsChanged} route={route} updateRoute={updateRoute} />
      )}
    </div>
  );
}
