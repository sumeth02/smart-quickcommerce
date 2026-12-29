import { useEffect, useState } from "react";
import { api, getCurrentCustomer, isOwnerCustomer } from "../api.js";
import ProductManager from "../components/ProductManager.jsx";
import { IconBag, IconSettings, IconUsers } from "../components/Icons.jsx";
import "./AdminPage.css";

const ROLE_OPTIONS = [
  { value: "customer", label: "Customer (customer)" },
  { value: "delivery", label: "Delivery Person (delivery)" },
  { value: "manager", label: "Store Manager (manager)" },
  { value: "admin", label: "Admin (admin)" }
];

export default function AdminPage({ onProductsChanged, route, updateRoute } = {}) {
  const tab = route?.adminTab === "products" ? "products" : "users";
  const userSearch = route?.userSearch || "";
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const currentUser = getCurrentCustomer();
  const isOwner = isOwnerCustomer(currentUser);
  const [userForm, setUserForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    password: "",
    role: "customer",
    mustChangePassword: false
  });
  const [editingUser, setEditingUser] = useState({});
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState(null);

  const loadUsers = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const u = await api.fetchAllUsers();
      setUsers(u);
    } catch (err) {
      setError(err.message || "Failed to load user accounts");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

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
        role: userForm.role,
        mustChangePassword: userForm.mustChangePassword
      });
      setSuccess(`Account "${created.name}" (${created.role}) created!`);
      setUserForm({
        name: "",
        email: "",
        phone: "",
        address: "",
        password: "",
        role: "customer",
        mustChangePassword: false
      });
      await loadUsers({ silent: true });
    } catch (err) {
      setError(err.message || "Failed to create account");
    }
  };

  const handleStartEditUser = (u) => {
    setConfirmDeleteUserId(null);
    setEditingUser((prev) => ({
      ...prev,
      [u.id]: {
        name: u.name || "",
        email: u.email || "",
        phone: u.phone || "",
        address: u.address || "",
        role: u.role || "customer",
        password: "",
        mustChangePassword: Boolean(u.mustChangePassword)
      }
    }));
    updateRoute?.({ editUserId: u.id });
  };

  // Restore inline user edit row on reload/copy when ?editUser=<id> is in URL
  useEffect(() => {
    const targetId = route?.editUserId;
    if (!targetId || users.length === 0) return;
    const match = users.find((u) => u.id === targetId);
    if (!match) {
      updateRoute?.({ editUserId: null }, { replace: true });
      return;
    }
    setEditingUser((prev) => {
      if (prev[targetId]) return prev;
      return {
        ...prev,
        [targetId]: {
          name: match.name || "",
          email: match.email || "",
          phone: match.phone || "",
          address: match.address || "",
          role: match.role || "customer",
          password: "",
          mustChangePassword: Boolean(match.mustChangePassword)
        }
      };
    });
  }, [route?.editUserId, users, updateRoute]);

  const handleCancelEditUser = (userId) => {
    setEditingUser((prev) => {
      const copy = { ...prev };
      delete copy[userId];
      return copy;
    });
    if (route?.editUserId === userId) {
      updateRoute?.({ editUserId: null });
    }
  };

  const handleSaveUser = async (userId) => {
    const draft = editingUser[userId];
    if (!draft) return;
    setError("");
    setSuccess("");
    try {
      const payload = {
        name: draft.name,
        email: draft.email,
        phone: draft.phone,
        address: draft.address,
        role: draft.role,
        mustChangePassword: Boolean(draft.mustChangePassword)
      };
      if (draft.password && draft.password.trim()) {
        payload.password = draft.password;
      }
      await api.updateUser(userId, payload);
      setSuccess("Account updated!");
      handleCancelEditUser(userId);
      await loadUsers({ silent: true });
    } catch (err) {
      setError(err.message || "Failed to update account");
    }
  };

  const handleToggleForceReset = async (u) => {
    setError("");
    setSuccess("");
    const nextFlag = !u.mustChangePassword;
    try {
      await api.updateUser(u.id, { mustChangePassword: nextFlag });
      setSuccess(
        nextFlag
          ? `"${u.name}" will be prompted to create a new password on next login.`
          : `Cleared password reset requirement for "${u.name}".`
      );
      await loadUsers({ silent: true });
    } catch (err) {
      setError(err.message || "Failed to update password reset flag");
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
      await loadUsers({ silent: true });
    } catch (err) {
      setError(err.message || "Failed to delete user");
    }
  };

  const visibleUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.role || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="admin-page">
      <div className="admin-header">
        <h1 className="inline-icon-text">
          <IconSettings size={24} />
          <span>Store Administration</span>
        </h1>
        <p>Manage user accounts, roles, password reset policies, product catalog, and inventory.</p>
      </div>

      <div className="manager-tabs" role="tablist" aria-label="Admin Sections">
        <button
          type="button"
          className={tab === "users" ? "chip active inline-icon-text" : "chip inline-icon-text"}
          onClick={() => updateRoute?.({ adminTab: "users" })}
        >
          <IconUsers size={15} />
          <span>Accounts &amp; Roles</span>
        </button>
        <button
          type="button"
          className={tab === "products" ? "chip active inline-icon-text" : "chip inline-icon-text"}
          onClick={() => updateRoute?.({ adminTab: "products" })}
        >
          <IconBag size={15} />
          <span>Add &amp; Manage Products</span>
        </button>
      </div>

      {tab === "users" ? (
      <section className="admin-section">
        <div className="admin-section-head">
          <h2>Accounts &amp; Role Management ({visibleUsers.length}{visibleUsers.length !== users.length ? ` / ${users.length}` : ""})</h2>
          <div className="admin-filter-row">
            <input
              type="search"
              className="admin-filter-input"
              placeholder="Search name, email, or role…"
              value={userSearch}
              onChange={(e) => updateRoute?.({ userSearch: e.target.value }, { replace: true, debounce: true })}
              aria-label="Search accounts"
            />
          </div>
        </div>
        {error && <div className="admin-msg error">{error}</div>}
        {success && <div className="admin-msg success">{success}</div>}

        {!isOwner ? (
          <p className="admin-owner-note">
            Only the Owner account (<strong>contact@josephrayar.me</strong>) can create, edit, force password resets on, or delete user accounts.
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

            <label className="admin-checkbox-label">
              <input
                type="checkbox"
                checked={userForm.mustChangePassword}
                onChange={(e) => setUserForm({ ...userForm, mustChangePassword: e.target.checked })}
              />
              <span>Require new password on next login</span>
            </label>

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
                  <th>Password Policy</th>
                  <th>Joined</th>
                  {isOwner && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {visibleUsers.map((u) => {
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
                      <td>
                        {isEditingThisUser ? (
                          <div className="inline-password-edit">
                            <input
                              type="password"
                              className="inline-edit-input user-input"
                              placeholder="New password (opt)"
                              minLength={8}
                              value={draft.password}
                              onChange={(e) =>
                                setEditingUser({ ...editingUser, [u.id]: { ...draft, password: e.target.value } })
                              }
                            />
                            {!rowIsOwner && (
                              <label className="inline-checkbox-label">
                                <input
                                  type="checkbox"
                                  checked={draft.mustChangePassword}
                                  onChange={(e) =>
                                    setEditingUser({
                                      ...editingUser,
                                      [u.id]: { ...draft, mustChangePassword: e.target.checked }
                                    })
                                  }
                                />
                                <span>Force reset on login</span>
                              </label>
                            )}
                          </div>
                        ) : u.mustChangePassword ? (
                          <span className="admin-badge badge-reset">Reset on login</span>
                        ) : (
                          <span className="admin-policy-ok">Active</span>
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
                                  <button
                                    type="button"
                                    className="btn-icon"
                                    onClick={() => handleToggleForceReset(u)}
                                    title="Toggle whether this user must create a new password on next login"
                                  >
                                    {u.mustChangePassword ? "Clear Reset" : "Force Reset"}
                                  </button>
                                )}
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
      ) : (
      <ProductManager onProductsChanged={onProductsChanged} route={route} updateRoute={updateRoute} />
      )}
    </div>
  );
}
