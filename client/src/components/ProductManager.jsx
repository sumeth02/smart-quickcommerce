import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import "../pages/AdminPage.css";

const CATEGORIES = [
  "Fruits & Vegetables",
  "Dairy & Eggs",
  "Bakery",
  "Pantry",
  "Beverages",
  "Snacks",
  "Household"
];

export default function ProductManager({ onProductsChanged, route, updateRoute } = {}) {
  const [products, setProducts] = useState([]);
  const [inventoryRows, setInventoryRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const search = route?.prodSearch || "";
  const categoryFilter = route?.prodCategory || "All";

  const [formData, setFormData] = useState({
    name: "",
    category: CATEGORIES[0],
    price: "",
    quantity: "10",
    imageUrl: ""
  });

  const [editing, setEditing] = useState({});
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadCatalogData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const [p, inv] = await Promise.all([
        api.fetchProducts().catch(() => []),
        api.fetchInventory().catch(() => [])
      ]);
      setProducts(p);
      setInventoryRows(inv);
    } catch (err) {
      setError(err.message || "Failed to load products");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalogData();
  }, [loadCatalogData]);

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const price = parseFloat(formData.price);
    const quantity = parseInt(formData.quantity, 10);

    if (!formData.name.trim()) {
      setError("Product name is required");
      return;
    }
    if (isNaN(price) || price <= 0) {
      setError("Price must be a positive number");
      return;
    }
    if (isNaN(quantity) || quantity < 0) {
      setError("Quantity must be a non-negative integer");
      return;
    }

    try {
      await api.createProduct({
        name: formData.name.trim(),
        category: formData.category,
        price,
        quantity,
        imageUrl: formData.imageUrl.trim() || undefined
      });
      setSuccess(`Product "${formData.name.trim()}" created successfully!`);
      setFormData({
        name: "",
        category: CATEGORIES[0],
        price: "",
        quantity: "10",
        imageUrl: ""
      });
      await loadCatalogData({ silent: true });
      onProductsChanged?.();
    } catch (err) {
      setError(err.message || "Failed to create product");
    }
  };

  const handleStartEdit = useCallback(
    (p, syncUrl = true) => {
      const prodInv = inventoryRows.filter((r) => r.productId === p.id);
      const currentStock = prodInv.length > 0 ? prodInv[0].quantity : 0;
      setEditing((prev) => ({
        ...prev,
        [p.id]: { price: p.price, stock: currentStock }
      }));
      if (syncUrl) updateRoute?.({ editProductId: p.id });
    },
    [inventoryRows, updateRoute]
  );

  // Restore inline edit row on reload/copy when ?editProduct=<id> is in URL
  useEffect(() => {
    const targetId = route?.editProductId;
    if (!targetId || products.length === 0) return;
    const match = products.find((p) => p.id === targetId);
    if (!match) {
      updateRoute?.({ editProductId: null }, { replace: true });
      return;
    }
    setEditing((prev) => {
      if (prev[targetId]) return prev;
      const prodInv = inventoryRows.filter((r) => r.productId === targetId);
      const currentStock = prodInv.length > 0 ? prodInv[0].quantity : 0;
      return { ...prev, [targetId]: { price: match.price, stock: currentStock } };
    });
  }, [route?.editProductId, products, inventoryRows, updateRoute]);

  const handleCancelEdit = (productId) => {
    setEditing((prev) => {
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
    if (route?.editProductId === productId) {
      updateRoute?.({ editProductId: null });
    }
  };

  const handleSaveEdit = async (productId) => {
    const editValues = editing[productId];
    if (!editValues) return;

    setError("");
    setSuccess("");
    try {
      const price = parseFloat(editValues.price);
      if (isNaN(price) || price <= 0) {
        setError("Price must be a positive number");
        return;
      }
      await api.updateProduct(productId, { price });

      const stock = parseInt(editValues.stock, 10);
      if (!isNaN(stock) && stock >= 0) {
        const prodInv = inventoryRows.filter((r) => r.productId === productId);
        await Promise.all(
          prodInv.map((row) => api.updateInventory(row.id, { quantity: stock }))
        );
      }

      setSuccess("Product updated successfully!");
      handleCancelEdit(productId);
      await loadCatalogData({ silent: true });
      onProductsChanged?.();
    } catch (err) {
      setError(err.message || "Failed to update product");
    }
  };

  const handleDeleteProduct = async (productId, name) => {
    setError("");
    setSuccess("");
    setDeletingId(productId);
    try {
      await api.deleteProduct(productId);
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      setInventoryRows((prev) => prev.filter((r) => r.productId !== productId));
      setConfirmDeleteId(null);
      setSuccess(`Product "${name}" deleted successfully!`);
      await loadCatalogData({ silent: true });
      onProductsChanged?.();
    } catch (err) {
      setError(err.message || "Failed to delete product");
    } finally {
      setDeletingId(null);
    }
  };

  const getProductStock = (productId) => {
    const rows = inventoryRows.filter((r) => r.productId === productId);
    return rows.length === 0 ? 0 : rows[0].quantity;
  };

  const visibleProducts = products.filter((p) => {
    const matchesCategory = categoryFilter === "All" || p.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery = !q || p.name.toLowerCase().includes(q) || (p.category || "").toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  return (
    <>
      {error && <div className="admin-msg error">{error}</div>}
      {success && <div className="admin-msg success">{success}</div>}

      <section className="admin-section">
        <h2>Add New Product</h2>
        <form className="admin-form" onSubmit={handleCreateProduct}>
          <div className="admin-form-group">
            <label htmlFor="prod-name">Product Name *</label>
            <input
              id="prod-name"
              type="text"
              placeholder="e.g. Organic Strawberries"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div className="admin-form-group">
            <label htmlFor="prod-cat">Category *</label>
            <select
              id="prod-cat"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="admin-form-group">
            <label htmlFor="prod-price">Price (€) *</label>
            <input
              id="prod-price"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="2.99"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              required
            />
          </div>

          <div className="admin-form-group">
            <label htmlFor="prod-qty">Initial Quantity *</label>
            <input
              id="prod-qty"
              type="number"
              min="0"
              placeholder="10"
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
              required
            />
          </div>

          <div className="admin-form-group">
            <label htmlFor="prod-img">Image URL (optional)</label>
            <input
              id="prod-img"
              type="url"
              placeholder="https://images.unsplash.com/..."
              value={formData.imageUrl}
              onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
            />
          </div>

          <button type="submit" className="admin-submit-btn">
            + Add Product
          </button>
        </form>
      </section>

      <section className="admin-section">
        <div className="admin-section-head">
          <h2>Product Catalog ({visibleProducts.length}{visibleProducts.length !== products.length ? ` / ${products.length}` : ""})</h2>
          <div className="admin-filter-row">
            <input
              type="search"
              className="admin-filter-input"
              placeholder="Search products…"
              value={search}
              onChange={(e) => updateRoute?.({ prodSearch: e.target.value }, { replace: true, debounce: true })}
              aria-label="Search product catalog"
            />
            <select
              className="admin-filter-select"
              value={categoryFilter}
              onChange={(e) => updateRoute?.({ prodCategory: e.target.value })}
              aria-label="Filter product category"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        {loading ? (
          <p>Loading products…</p>
        ) : (
          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Image</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((p) => {
                  const isEditing = Boolean(editing[p.id]);
                  const currentStock = getProductStock(p.id);

                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="product-thumb">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt={p.name} />
                          ) : (
                            <span className="product-thumb-fallback">{p.name.slice(0, 2).toUpperCase()}</span>
                          )}
                        </div>
                      </td>
                      <td><strong>{p.name}</strong></td>
                      <td>{p.category}</td>
                      <td>
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.01"
                            className="inline-edit-input"
                            value={editing[p.id].price}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                [p.id]: { ...editing[p.id], price: e.target.value }
                              })
                            }
                          />
                        ) : (
                          `€${p.price.toFixed(2)}`
                        )}
                      </td>
                      <td>
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            className="inline-edit-input"
                            value={editing[p.id].stock}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                [p.id]: { ...editing[p.id], stock: e.target.value }
                              })
                            }
                          />
                        ) : (
                          <span>{currentStock} units</span>
                        )}
                      </td>
                      <td>
                        <div className="table-actions">
                          {isEditing ? (
                            <>
                              <button type="button" className="btn-icon save" onClick={() => handleSaveEdit(p.id)}>
                                Save
                              </button>
                              <button type="button" className="btn-icon" onClick={() => handleCancelEdit(p.id)}>
                                Cancel
                              </button>
                            </>
                          ) : confirmDeleteId === p.id ? (
                            <>
                              <button
                                type="button"
                                className="btn-icon danger-solid"
                                disabled={deletingId === p.id}
                                onClick={() => handleDeleteProduct(p.id, p.name)}
                              >
                                {deletingId === p.id ? "Deleting…" : "Confirm"}
                              </button>
                              <button
                                type="button"
                                className="btn-icon"
                                disabled={deletingId === p.id}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => { setConfirmDeleteId(null); handleStartEdit(p); }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn-icon danger"
                                onClick={() => setConfirmDeleteId(p.id)}
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
