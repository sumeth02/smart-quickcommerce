import { useEffect, useState } from "react";
import { api } from "../api.js";
import "./AdminPage.css";

const CATEGORIES = [
  "Fruits & Vegetables",
  "Dairy & Eggs",
  "Bakery",
  "Pantry",
  "Beverages",
  "Snacks",
  "Household"
];

export default function AdminPage() {
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [inventoryRows, setInventoryRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // New product form
  const [formData, setFormData] = useState({
    name: "",
    category: CATEGORIES[0],
    price: "",
    quantity: "10",
    imageUrl: ""
  });

  // Inline editing state: { [productId]: { price, quantity } }
  const [editing, setEditing] = useState({});

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const [u, p, inv] = await Promise.all([
        api.fetchAllUsers().catch((err) => {
          console.error("Failed to load users:", err);
          return [];
        }),
        api.fetchProducts().catch(() => []),
        api.fetchInventory().catch(() => [])
      ]);
      setUsers(u);
      setProducts(p);
      setInventoryRows(inv);
    } catch (err) {
      setError(err.message || "Failed to load admin data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to create product");
    }
  };

  const handleStartEdit = (p) => {
    // Calculate total stock or representative stock for this product
    const prodInv = inventoryRows.filter((r) => r.productId === p.id);
    const currentStock = prodInv.length > 0 ? prodInv[0].quantity : 0;
    setEditing((prev) => ({
      ...prev,
      [p.id]: {
        price: p.price,
        stock: currentStock
      }
    }));
  };

  const handleCancelEdit = (productId) => {
    setEditing((prev) => {
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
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
      // Update product price
      await api.updateProduct(productId, { price });

      // If stock changed, update inventory rows for this product
      const stock = parseInt(editValues.stock, 10);
      if (!isNaN(stock) && stock >= 0) {
        const prodInv = inventoryRows.filter((r) => r.productId === productId);
        await Promise.all(
          prodInv.map((row) => api.updateInventory(row.id, { quantity: stock }))
        );
      }

      setSuccess("Product updated successfully!");
      handleCancelEdit(productId);
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to update product");
    }
  };

  const handleDeleteProduct = async (productId, name) => {
    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return;
    setError("");
    setSuccess("");
    try {
      await api.deleteProduct(productId);
      setSuccess(`Product "${name}" deleted successfully!`);
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to delete product");
    }
  };

  const getProductStock = (productId) => {
    const rows = inventoryRows.filter((r) => r.productId === productId);
    if (rows.length === 0) return 0;
    return rows[0].quantity; // Or rows.reduce((s, r) => s + r.quantity, 0)
  };

  return (
    <div className="admin-page">
      <div className="admin-header">
        <h1>⚙️ Store Administration</h1>
        <p>Manage product catalog, inventory stock levels, and view registered users.</p>
      </div>

      {error && <div className="admin-msg error">{error}</div>}
      {success && <div className="admin-msg success">{success}</div>}

      {/* Add Product Form */}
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

      {/* Products Table */}
      <section className="admin-section">
        <h2>Product Catalog ({products.length})</h2>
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
                {products.map((p) => {
                  const isEditing = Boolean(editing[p.id]);
                  const currentStock = getProductStock(p.id);

                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="product-thumb">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt={p.name} />
                          ) : (
                            <span>{p.emoji || "🛒"}</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <strong>{p.name}</strong>
                      </td>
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
                              <button
                                className="btn-icon save"
                                onClick={() => handleSaveEdit(p.id)}
                              >
                                Save
                              </button>
                              <button
                                className="btn-icon"
                                onClick={() => handleCancelEdit(p.id)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                className="btn-icon"
                                onClick={() => handleStartEdit(p)}
                              >
                                Edit
                              </button>
                              <button
                                className="btn-icon danger"
                                onClick={() => handleDeleteProduct(p.id, p.name)}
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

      {/* Registered Users Table */}
      <section className="admin-section">
        <h2>Registered Users ({users.length})</h2>
        {loading ? (
          <p>Loading users…</p>
        ) : (
          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Phone</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>#{u.id}</td>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`admin-badge badge-${u.role === "admin" ? "admin" : "customer"}`}>
                        {u.role || "customer"}
                      </span>
                    </td>
                    <td>{u.phone || "—"}</td>
                    <td>{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
