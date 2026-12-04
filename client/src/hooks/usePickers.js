import { useCallback, useEffect, useState } from "react";

export default function usePickers() {
  const [pickers, setPickers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPickers = useCallback(async () => {
    try {
      setError("");
      setLoading(true);
      const res = await fetch("/api/pickers");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPickers(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  async function deletePicker(id) {
    const res = await fetch(`/api/pickers/${id}`, { method: "DELETE" });
    if (res.ok) {
      setPickers((prev) => prev.filter((p) => p.id !== id));
    } else {
      setError(`Delete failed: HTTP ${res.status}`);
    }
  }

  async function togglePicker(id, nextActive) {
    const res = await fetch(`/api/pickers/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: nextActive })
    });
    if (res.ok) {
      const updated = await res.json();
      setPickers((prev) => prev.map((p) => (p.id === id ? updated : p)));
    } else {
      setError(`Update failed: HTTP ${res.status}`);
    }
  }

  useEffect(() => {
    loadPickers();
  }, [loadPickers]);

  return { pickers, loading, error, reload: loadPickers, deletePicker, togglePicker };
}