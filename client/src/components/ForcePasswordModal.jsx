import { useState } from "react";
import { api } from "../api.js";
import { IconLock } from "./Icons.jsx";

export default function ForcePasswordModal({ user, onPasswordUpdated, onLogout }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("New password must be different from your old password.");
      return;
    }

    setSaving(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      onPasswordUpdated(res.customer);
    } catch (err) {
      setError(err.message || "Could not update password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="force-pw-title">
      <div className="modal-content force-pw-modal">
        <h2 id="force-pw-title" className="inline-icon-text" style={{ marginTop: 0 }}>
          <IconLock size={20} />
          <span>Create New Password</span>
        </h2>
        <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginTop: 0 }}>
          Hello <strong>{user?.name}</strong>, an administrator requires you to set a new password before continuing.
        </p>

        {error && <p className="error">{error}</p>}

        <form onSubmit={handleSubmit}>
          <input
            type="password"
            placeholder="Old / Current Password *"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <input
            type="password"
            minLength={8}
            placeholder="New Password (min 8 characters) *"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <input
            type="password"
            minLength={8}
            placeholder="Confirm New Password *"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save New Password"}
          </button>
          <button type="button" onClick={onLogout} disabled={saving}>
            Log Out
          </button>
        </form>
      </div>
    </div>
  );
}
