import { useEffect, useState } from "react";
import { api, getCurrentCustomer, isOwnerCustomer } from "../api.js";
import "./AdminPage.css";

const ROLE_OPTIONS = [
  { value: "customer", label: "User (customer)" },
  { value: "delivery", label: "Delivery Person (delivery)" },
  { value: "manager", label: "Store Manager (manager)" },
  { value: "admin", label: "Admin (admin)" }
];

const CATEGORIES = [
  "Fruits & Vegetables",
  "Dairy & Eggs",
  "Bakery",
  "Pantry",
  "Beverages",
  "Snacks",
  "Household"
];

export default function AdminPage({ onProductsChanged } = {}) {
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

  // Inline editing & delete confirmation state
  const [editing, setEditing] = useState({});
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // Owner-only user creation & inline editing state
  const currentUser = getCurrentCustomer();
  const isOwner = isOwnerCustomer(currentUser);
  const [userForm, setUserForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    password: "",
    role: "customer"
  });
  const [editingUser, setEditingUser] = useState({}); // { [userId]: { name, email, phone, address, role } }
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState(null);

  const loadData = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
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
      if (!silent) setLoading(false);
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
      await loadData({ silent: true });
      onProductsChanged?.();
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
      await loadData({ silent: true });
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
      await loadData({ silent: true });
      onProductsChanged?.();
    } catch (err) {
      setError(err.message || "Failed to delete product");
    } finally {
      setDeletingId(null);
    }
  };

  const getProductStock = (productId) => {
    const rows = inventoryRows.filter((r) => r.productId === productId);
    if (rows.length === 0) return 0;
    return rows[0].quantity; // Or rows.reduce((s, r) => s + r.quantity, 0)
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      const created = await api.createUser({
        name: userForm.name.trim(),
        email: userForm.email.trim(),
        phone: userForm.phone.trim(),
        address: userForm.address.trim(),
        password: userForm.password,
        role: userForm.role
      });
      setSuccess(`Account "${created.name}" (${created.role}) created!`);
      setUserForm({
        name: "",
        email: "",
        phone: "",
        address: "",
        password: "",
        role: "customer"
      });
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to create account");
    }
  };

  const handleStartEditUser = (u) => {
    setEditingUser((prev) => ({
      ...prev,
      [u.id]: {
        name: u.name || "",
        email: u.email || "",
        phone: u.phone || "",
        address: u.address || "",
        role: u.role || "customer"
      }
    }));
  };

  const handleCancelEditUser = (userId) => {
    setEditingUser((prev) => {
      const copy = { ...prev };
      delete copy[userId];
      return copy;
    });
  };

  const handleSaveUser = async (userId) => {
    const draft = editingUser[userId];
    if (!draft) return;
    setError("");
    setSuccess("");
    try {
      await api.updateUser(userId, draft);
      setSuccess("User account updated!");
      handleCancelEditUser(userId);
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to update user");
    }
  };

  const handleDeleteUser = async (u) => {
    setError("");
    setSuccess("");
    try {
      await api.deleteUser(u.id);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
      setConfirmDeleteUserId(null);
      setSuccess(`Account "${u.name}" deleted.`);
      await loadData({ silent: true });
    } catch (err) {
      setError(err.message || "Failed to delete user");
    }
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
        {error && <div className="admin-msg error">{error}</div>}
        {success && <div className="admin-msg success">{success}</div>}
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
                            <span className="product-thumb-fallback">{p.name.slice(0, 2).toUpperCase()}</span>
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
                                type="button"
                                className="btn-icon save"
                                onClick={() => handleSaveEdit(p.id)}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => handleCancelEdit(p.id)}
                              >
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

      {/* Registered Users & Role Management */}
      <section className="admin-section">
        <h2>Registered Users &amp; Roles ({users.length})</h2>
        {!isOwner ? (
          <p className="admin-owner-note">
            Only the Owner account (<strong>contact@josephrayar.me</strong>) can create admin/staff accounts, edit user info, or change roles.
          </p>
        ) : (
          <form className="admin-form admin-user-form" onSubmit={handleCreateUser}>
            <div className="admin-form-group">
              <label htmlFor="usr-name">Full Name *</label>
              <input
                id="usr-name"
                type="text"
                placeholder="e.g. Alex Rider"
                value={userForm.name}
                onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                required
              />
            </div>

            <div className="admin-form-group">
              <label htmlFor="usr-email">Email *</label>
              <input
                id="usr-email"
                type="email"
                placeholder="alex@example.com"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                required
              />
            </div>

            <div className="admin-form-group">
              <label htmlFor="usr-phone">Mobile Number</label>
              <input
                id="usr-phone"
                type="tel"
                placeholder="+33 6 12 34 56 78"
                value={userForm.phone}
                onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
              />
            </div>

            <div className="admin-form-group">
              <label htmlFor="usr-address">Address</label>
              <input
                id="usr-address"
                type="text"
                placeholder="12 Rue de Paris"
                value={userForm.address}
                onChange={(e) => setUserForm({ ...userForm, address: e.target.value })}
              />
            </div>

            <div className="admin-form-group">
              <label htmlFor="usr-pass">Password (min 8) *</label>
              <input
                id="usr-pass"
                type="password"
                minLength={8}
                placeholder="Min 8 characters"
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                required
              />
            </div>

            <div className="admin-form-group">
              <label htmlFor="usr-role">Role *</label>
              <select
                id="usr-role"
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>

            <button type="submit" className="admin-submit-btn">
              + Create Account
            </button>
          </form>
        )}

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
                  <th>Mobile</th>
                  <th>Address</th>
                  <th>Role</th>
                  <th>Joined</th>
                  {isOwner && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isEditingThisUser = Boolean(editingUser[u.id]);
                  const draft = editingUser[u.id];
                  const rowIsOwner = Boolean(u.isOwner || u.email === "contact@josephrayar.me");

                  return (
                    <tr key={u.id}>
                      <td>#{u.id}</td>
                      <td>
                        {isEditingThisUser ? (
                          <input
                            type="text"
                            className="inline-edit-input user-input"
                            value={draft.name}
                            onChange={(e) =>
                              setEditingUser({ ...editingUser, [u.id]: { ...draft, name: e.target.value } })
                            }
                          />
                        ) : (
                          <strong>{u.name}</strong>
                        )}
                      </td>
                      <td>
                        {isEditingThisUser ? (
                          <input
                            type="email"
                            className="inline-edit-input user-input"
                            value={draft.email}
                            disabled={rowIsOwner}
                            onChange={(e) =>
                              setEditingUser({ ...editingUser, [u.id]: { ...draft, email: e.target.value } })
                            }
                          />
                        ) : (
                          u.email
                        )}
                      </td>
                      <td>
                        {isEditingThisUser ? (
                          <input
                            type="tel"
                            className="inline-edit-input user-input"
                            value={draft.phone}
                            onChange={(e) =>
                              setEditingUser({ ...editingUser, [u.id]: { ...draft, phone: e.target.value } })
                            }
                          />
                        ) : (
                          u.phone || "—"
                        )}
                      </td>
                      <td>
                        {isEditingThisUser ? (
                          <input
                            type="text"
                            className="inline-edit-input user-input"
                            value={draft.address}
                            onChange={(e) =>
                              setEditingUser({ ...editingUser, [u.id]: { ...draft, address: e.target.value } })
                            }
                          />
                        ) : (
                          u.address || "—"
                        )}
                      </td>
                      <td>
                        {isEditingThisUser ? (
                          <select
                            className="inline-edit-input user-input"
                            value={draft.role}
                            disabled={rowIsOwner}
                            onChange={(e) =>
                              setEditingUser({ ...editingUser, [u.id]: { ...draft, role: e.target.value } })
                            }
                          >
                            {ROLE_OPTIONS.map((r) => (
                              <option key={r.value} value={r.value}>{r.value}</option>
                            ))}
                          </select>
                        ) : (
                          <span className={`admin-badge badge-${u.role || "customer"}`}>
                            {rowIsOwner ? "owner / admin" : (u.role || "customer")}
                          </span>
                        )}
                      </td>
                      <td>{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}</td>
                      {isOwner && (
                        <td>
                          <div className="table-actions">
                            {isEditingThisUser ? (
                              <>
                                <button type="button" className="btn-icon save" onClick={() => handleSaveUser(u.id)}>
                                  Save
                                </button>
                                <button type="button" className="btn-icon" onClick={() => handleCancelEditUser(u.id)}>
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button type="button" className="btn-icon" onClick={() => handleStartEditUser(u)}>
                                  Edit
                                </button>
                                {!rowIsOwner && (
                                  confirmDeleteUserId === u.id ? (
                                    <>
                                      <button type="button" className="btn-icon danger-solid" onClick={() => handleDeleteUser(u)}>
                                        Confirm
                                      </button>
                                      <button type="button" className="btn-icon" onClick={() => setConfirmDeleteUserId(null)}>
                                        Cancel
                                      </button>
                                    </>
                                  ) : (
                                    <button type="button" className="btn-icon danger" onClick={() => setConfirmDeleteUserId(u.id)}>
                                      Delete
                                    </button>
                                  )
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
