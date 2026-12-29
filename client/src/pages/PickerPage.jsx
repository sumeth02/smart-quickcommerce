import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { IconAlert, IconBag, IconBox, IconCheck, IconClock, IconRefresh, IconTruck } from "../components/Icons.jsx";
import "./PickerPage.css";

const TARGET_SECONDS = 120;

function formatTime(total) {
  const minutes = String(Math.floor(total / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export default function PickerPage({ route, updateRoute } = {}) {
  const [stores, setStores] = useState([]);
  const storeFilter = route?.storeFilter || "all";
  const [pickers, setPickers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [active, setActive] = useState(null); // { orderId, startedAt, lines, complete }
  const [result, setResult] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [storeList, pickerList, orderList, taskList] = await Promise.all([
        api.darkStores(),
        api.pickers(),
        api.allOrders(),
        api.pickerTasks()
      ]);
      setStores(Array.isArray(storeList) ? storeList : (storeList?.stores ?? []));
      setPickers(Array.isArray(pickerList) ? pickerList : []);
      setOrders(Array.isArray(orderList) ? orderList : []);
      setTasks(Array.isArray(taskList) ? taskList : []);
    } catch (err) {
      setError(err.message || "Failed to load orders");
    }
  }, []);

  useEffect(() => {
    loadData();
    const id = setInterval(loadData, 5000);
    return () => clearInterval(id);
  }, [loadData]);

  const startedAt = active?.startedAt;
  useEffect(() => {
    if (!startedAt) return undefined;
    const tick = () => setElapsed(Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  const storeName = (darkStoreId) => {
    const match = stores.find((s) => s.id === darkStoreId);
    return match ? match.name.replace("Dark Store - ", "") : `Store #${darkStoreId}`;
  };

  const pickerForStore = (darkStoreId) =>
    pickers.find((p) => p.darkStoreId === darkStoreId && p.active) || pickers.find((p) => p.active) || pickers[0];

  const buildActiveFromOrder = useCallback((order, task) => {
    const scannedMap = task?.scanned ?? {};
    const lines = order.items.map((l) => ({
      productId: l.productId,
      name: l.name,
      required: l.quantity,
      scanned: scannedMap[l.productId] ?? 0
    }));
    return {
      orderId: order.id,
      startedAt: task?.startedAt || new Date().toISOString(),
      lines,
      complete: lines.every((l) => l.scanned >= l.required)
    };
  }, []);

  // Sync URL ?pack=<orderId> with active packing view on load or Back/Forward navigation
  useEffect(() => {
    const targetId = route?.packOrderId;
    if (!targetId) {
      if (active) setActive(null);
      return;
    }
    if (orders.length === 0) return;
    const targetOrder = orders.find((o) => o.id === targetId);
    if (!targetOrder || !["PLACED", "PICKING"].includes(targetOrder.status)) {
      if (active) setActive(null);
      updateRoute?.({ packOrderId: null }, { replace: true });
      return;
    }
    if (targetOrder.status === "PICKING" && (!active || active.orderId !== targetId)) {
      const task = tasks.find((t) => t.orderId === targetOrder.id);
      setActive(buildActiveFromOrder(targetOrder, task));
    }
  }, [route?.packOrderId, orders, tasks, active, buildActiveFromOrder, updateRoute]);

  const startPacking = async (order) => {
    setError("");
    setResult(null);
    const picker = pickerForStore(order.darkStoreId);
    if (!picker) {
      setError("No active picker found for this dark store.");
      return;
    }
    setBusyId(order.id);
    try {
      const task = await api.claimOrder(order.id, picker.id);
      setActive(buildActiveFromOrder(order, task));
      updateRoute?.({ packOrderId: order.id });
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const resumePacking = (order) => {
    setError("");
    setResult(null);
    const task = tasks.find((t) => t.orderId === order.id);
    setActive(buildActiveFromOrder(order, task));
    updateRoute?.({ packOrderId: order.id });
  };

  const scan = async (productId) => {
    setError("");
    try {
      const progress = await api.scanItem(active.orderId, productId);
      setActive((prev) => ({ ...prev, lines: progress.lines, complete: progress.complete }));
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const quickPackOrder = async (order, currentLines) => {
    setError("");
    setBusyId(order.id);
    try {
      const task = tasks.find((t) => t.orderId === order.id);
      const lines = currentLines || buildActiveFromOrder(order, task).lines;
      for (const line of lines) {
        const remaining = Math.max(0, line.required - line.scanned);
        for (let i = 0; i < remaining; i++) {
          await api.scanItem(order.id, line.productId);
        }
      }
      const packedTask = await api.packOrder(order.id);
      setResult({
        orderId: packedTask.orderId,
        seconds: packedTask.pickDurationSeconds,
        withinTarget: packedTask.withinTarget
      });
      setActive(null);
      updateRoute?.({ packOrderId: null });
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const packActive = async () => {
    setError("");
    try {
      const task = await api.packOrder(active.orderId);
      setResult({
        orderId: task.orderId,
        seconds: task.pickDurationSeconds,
        withinTarget: task.withinTarget
      });
      setActive(null);
      updateRoute?.({ packOrderId: null });
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const matchesStore = (order) => storeFilter === "all" || order.darkStoreId === Number(storeFilter);
  const placedOrders = orders.filter((o) => o.status === "PLACED" && matchesStore(o));
  const pickingOrders = orders.filter((o) => o.status === "PICKING" && matchesStore(o));
  const packedOrders = orders.filter((o) => o.status === "PACKED" && matchesStore(o));

  const done = active ? active.lines.reduce((sum, l) => sum + l.scanned, 0) : 0;
  const total = active ? active.lines.reduce((sum, l) => sum + l.required, 0) : 0;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <main className="main picker-page">
      <div className="picker-header-bar">
        <div>
          <h1 className="inline-icon-text">
            <IconBox size={24} />
            <span>Store Order Preparation</span>
          </h1>
          <p className="picker-hint">
            Move orders through <strong>Packing your items</strong> and <strong>Packed &amp; ready</strong> (under 2 min target).
          </p>
        </div>

        <div className="picker-controls">
          <label>
            Dark store
            <select
              value={storeFilter}
              onChange={(e) => updateRoute?.({ storeFilter: e.target.value })}
              disabled={active !== null}
            >
              <option value="all">All Dark Stores ({stores.length})</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="chip picker-refresh-btn inline-icon-text" onClick={loadData}>
            <IconRefresh size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="picker-error inline-icon-text">
          <IconAlert size={16} />
          <span>{error}</span>
        </p>
      )}

      {result && (
        <p className={result.withinTarget ? "picker-result ok inline-icon-text" : "picker-result late inline-icon-text"}>
          {result.withinTarget ? <IconCheck size={16} /> : <IconClock size={16} />}
          <span>
            Order #{result.orderId} marked <strong>Packed &amp; ready</strong> in {formatTime(result.seconds)}{" "}
            {result.withinTarget ? "— within the 2-minute target" : "— over the 2-minute target"}
          </span>
        </p>
      )}

      {active ? (
        <section className="picker-card">
          <header className="picker-card-head">
            <div>
              <h2 className="inline-icon-text">
                <IconBag size={18} />
                <span>Packing your items · Order #{active.orderId}</span>
              </h2>
              <small className="picker-hint">Scan each item or click Mark Packed &amp; Ready when finished.</small>
            </div>
            <span className={elapsed > TARGET_SECONDS ? "picker-timer over inline-icon-text" : "picker-timer inline-icon-text"}>
              <IconClock size={15} />
              <span>{formatTime(elapsed)}</span>
            </span>
          </header>

          <div className="picker-progress" aria-label="Scan progress">
            <div className="picker-progress-bar" style={{ width: `${percent}%` }} />
          </div>
          <p className="picker-hint">
            {done} / {total} items scanned
          </p>

          <ul className="picker-lines">
            {active.lines.map((line) => (
              <li key={line.productId}>
                <span>
                  {line.name} <strong>{line.scanned} / {line.required}</strong>
                </span>
                <button
                  type="button"
                  className="chip inline-icon-text"
                  onClick={() => scan(line.productId)}
                  disabled={line.scanned >= line.required}
                >
                  {line.scanned >= line.required ? (
                    <>
                      <IconCheck size={14} />
                      <span>Scanned</span>
                    </>
                  ) : (
                    "Scan +1"
                  )}
                </button>
              </li>
            ))}
          </ul>

          <div className="picker-actions">
            {active.complete ? (
              <button type="button" className="chip active picker-pack inline-icon-text" onClick={packActive}>
                <IconBox size={15} />
                <span>Mark Packed &amp; Ready</span>
              </button>
            ) : (
              <button
                type="button"
                className="chip active picker-pack inline-icon-text"
                disabled={busyId === active.orderId}
                onClick={() => quickPackOrder({ id: active.orderId, items: active.lines }, active.lines)}
              >
                <IconBox size={15} />
                <span>{busyId === active.orderId ? "Packing…" : "Scan All & Mark Packed & Ready"}</span>
              </button>
            )}
            <button
              type="button"
              className="chip"
              onClick={() => {
                setActive(null);
                updateRoute?.({ packOrderId: null });
              }}
            >
              ← Back to All Orders
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="picker-card">
            <h2 className="inline-icon-text">
              <IconCheck size={18} />
              <span>New Orders to Pack ({placedOrders.length})</span>
            </h2>
            {placedOrders.length === 0 ? (
              <p className="picker-hint">No newly placed orders waiting to start packing.</p>
            ) : (
              <ul className="picker-lines">
                {placedOrders.map((order) => (
                  <li key={order.id}>
                    <div className="picker-order-meta">
                      <strong>Order #{order.id} · {storeName(order.darkStoreId)}</strong>
                      <small>
                        {order.items.map((l) => `${l.quantity}× ${l.name}`).join(", ")} · €{Number(order.total || 0).toFixed(2)}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="chip active inline-icon-text"
                      disabled={busyId === order.id}
                      onClick={() => startPacking(order)}
                    >
                      <IconBag size={14} />
                      <span>{busyId === order.id ? "Starting…" : "Start Packing"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="picker-card">
            <h2 className="inline-icon-text">
              <IconBag size={18} />
              <span>Packing your items ({pickingOrders.length})</span>
            </h2>
            {pickingOrders.length === 0 ? (
              <p className="picker-hint">No orders currently being packed.</p>
            ) : (
              <ul className="picker-lines">
                {pickingOrders.map((order) => {
                  const task = tasks.find((t) => t.orderId === order.id);
                  const scannedCount = task
                    ? Object.values(task.scanned || {}).reduce((s, n) => s + n, 0)
                    : 0;
                  const requiredCount = order.items.reduce((s, l) => s + l.quantity, 0);
                  return (
                    <li key={order.id}>
                      <div className="picker-order-meta">
                        <div>
                          <strong>Order #{order.id} · {storeName(order.darkStoreId)}</strong>{" "}
                          <span className="picker-status-pill picking">Packing your items</span>
                        </div>
                        <small>
                          {scannedCount}/{requiredCount} scanned · {order.items.map((l) => `${l.quantity}× ${l.name}`).join(", ")}
                        </small>
                      </div>
                      <div className="picker-actions">
                        <button type="button" className="chip" onClick={() => resumePacking(order)}>
                          Scan Items
                        </button>
                        <button
                          type="button"
                          className="chip active inline-icon-text"
                          disabled={busyId === order.id}
                          onClick={() => quickPackOrder(order)}
                        >
                          <IconBox size={14} />
                          <span>{busyId === order.id ? "Packing…" : "Mark Packed & Ready"}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="picker-card">
            <h2 className="inline-icon-text">
              <IconBox size={18} />
              <span>Packed &amp; ready ({packedOrders.length})</span>
            </h2>
            {packedOrders.length === 0 ? (
              <p className="picker-hint">No packed orders waiting for rider pickup yet.</p>
            ) : (
              <ul className="picker-lines">
                {packedOrders.map((order) => {
                  const task = tasks.find((t) => t.orderId === order.id);
                  return (
                    <li key={order.id}>
                      <div className="picker-order-meta">
                        <div>
                          <strong>Order #{order.id} · {storeName(order.darkStoreId)}</strong>{" "}
                          <span className="picker-status-pill packed">Packed &amp; ready</span>
                        </div>
                        <small>
                          {order.items.map((l) => `${l.quantity}× ${l.name}`).join(", ")} · €{Number(order.total || 0).toFixed(2)}
                          {task?.pickDurationSeconds != null ? ` · Packed in ${formatTime(task.pickDurationSeconds)}` : ""}
                        </small>
                      </div>
                      <span className="picker-ready-note inline-icon-text">
                        <IconTruck size={15} />
                        <span>Waiting for Delivery Partner</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
