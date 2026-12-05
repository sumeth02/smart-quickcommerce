import { useEffect, useState } from "react";

export default function PickerForm({ onCreated }) {
  const [name, setName] = useState("");
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/darkstores")
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.stores ?? []);
        setStores(list);
        if (list.length > 0) setStoreId(String(list[0].id));
      })
      .catch((err) => setError(err.message));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/pickers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, darkStoreId: Number(storeId) })
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error?.message ?? body.message ?? `HTTP ${res.status}`);
      return;
    }
    setName("");
    onCreated();
  }

  return (
    <form onSubmit={handleSubmit}>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" required />
      <select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
        {stores.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <button type="submit">Add</button>
      {error && <p style={{ color: "red" }}>{error}</p>}
    </form>
  );
}