import { useCallback, useEffect, useState } from "react";
import { api, getCurrentCustomer } from "../api.js";
import { IconCheck, IconRefresh, IconTruck } from "../components/Icons.jsx";
import "./DeliveryPage.css";

const ACCEPTABLE_STATUSES = new Set(["PLACED", "PICKING", "PACKED"]);

export default function DeliveryPage({ route, updateRoute } = {}) {
  const currentUser = getCurrentCustomer();
  const [riders, setRiders] = useState([]);
  const selectedRiderId = route?.riderId || "";
  const deliveryTab = route?.deliveryTab || "all";
  const [incomingOrders, setIncomingOrders] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError("");
      const [riderList, orderList, deliveryList] = await Promise.all([
        api.riders(),
        api.allOrders(),
        api.deliveries()
      ]);
      const claimedOrderIds = new Set(
        deliveryList.filter((d) => d.status !== "CANCELLED").map((d) => d.orderId)
      );
      const waiting = orderList.filter(
        (o) => ACCEPTABLE_STATUSES.has(o.status) && !claimedOrderIds.has(o.id)
      );

      setRiders(riderList);
      setIncomingOrders(waiting);
      setDeliveries(deliveryList);
      if (riderList.length > 0 && (!selectedRiderId || !riderList.some((r) => String(r.id) === String(selectedRiderId)))) {
        const available = riderList.find((r) => r.status === "AVAILABLE") || riderList[0];
        updateRoute?.({ riderId: String(available.id) }, { replace: true });
      }
    } catch (err) {
      setError(err.message || "Failed to load delivery queue");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedRiderId, updateRoute]);

  useEffect(() => {
    loadAll();
    const timer = setInterval(() => loadAll({ silent: true }), 10000);
    return () => clearInterval(timer);
  }, [loadAll]);

  const handleAcceptOrder = async (orderId) => {
    setError("");
    setSuccess("");
    try {
      await api.createDelivery({
        orderId,
        riderId: selectedRiderId ? Number(selectedRiderId) : undefined
      });
      setSuccess(`Accepted order #${orderId} for delivery.`);
      await loadAll({ silent: true });
    } catch (err) {
      setError(err.message || "Could not accept delivery");
    }
  };

  const handleAdvanceStatus = async (deliveryId, nextStatus) => {
    setError("");
    setSuccess("");
    try {
      await api.updateDeliveryStatus(deliveryId, nextStatus);
      setSuccess(`Delivery #${deliveryId} updated to ${nextStatus}.`);
      await loadAll({ silent: true });
    } catch (err) {
      setError(err.message || "Could not update delivery status");
    }
  };

  const handleRiderStatusChange = async (status) => {
    if (!selectedRiderId) return;
    setError("");
    try {
      await api.updateRiderStatus(Number(selectedRiderId), status);
      await loadAll({ silent: true });
    } catch (err) {
      setError(err.message || "Failed to update rider status");
    }
  };

  const selectedRider = riders.find((r) => String(r.id) === String(selectedRiderId));

  return (
    <div className="delivery-page">
      <div className="delivery-header">
        <div>
          <h1 className="inline-icon-text">
            <IconTruck size={24} />
            <span>Delivery Partner Dashboard</span>
          </h1>
          <p>Signed in as <strong>{currentUser?.name}</strong> ({currentUser?.role})</p>
        </div>
        <div className="rider-controls">
          <button type="button" className="chip inline-icon-text" onClick={() => loadAll()}>
            <IconRefresh size={14} />
            <span>Refresh</span>
          </button>
          <label>
            <span>Rider Profile</span>
            <select value={selectedRiderId} onChange={(e) => updateRoute?.({ riderId: e.target.value })}>
              {riders.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.vehicle} ({r.status})
                </option>
              ))}
            </select>
          </label>
          {selectedRider && (
            <div className="rider-status-pills">
              {["AVAILABLE", "OFFLINE"].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={selectedRider.status === st ? "chip active" : "chip"}
                  onClick={() => handleRiderStatusChange(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {error && <div className="delivery-msg error">{error}</div>}
      {success && <div className="delivery-msg success">{success}</div>}

      <div className="manager-tabs" role="tablist" aria-label="Delivery Sections">
        {[
          { key: "all", label: "All Queues" },
          { key: "available", label: `Waiting Pickup (${incomingOrders.length})` },
          { key: "active", label: `Active & Recent (${deliveries.length})` }
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            className={deliveryTab === item.key ? "chip active" : "chip"}
            onClick={() => updateRoute?.({ deliveryTab: item.key })}
          >
            {item.label}
          </button>
        ))}
      </div>

      {(deliveryTab === "all" || deliveryTab === "available") && (
      <section className="delivery-section">
        <h2>Placed &amp; Ready Orders ({incomingOrders.length})</h2>
        {loading ? (
          <p>Loading orders…</p>
        ) : incomingOrders.length === 0 ? (
          <p className="delivery-empty">No placed or packed orders waiting for pickup right now.</p>
        ) : (
          <div className="delivery-cards">
            {incomingOrders.map((order) => (
              <div key={order.id} className="delivery-card">
                <div>
                  <strong>
                    Order #{order.id} · <span className="delivery-status">{order.status}</span>
                  </strong>
                  <p>
                    {order.items?.map((i) => `${i.quantity}× ${i.name}`).join(", ") || "Items"} ·{" "}
                    <strong>€{Number(order.total || 0).toFixed(2)}</strong>
                  </p>
                  <small>
                    Store #{order.darkStoreId}
                    {order.address ? ` · ${order.address.label || JSON.stringify(order.address)}` : ""}
                  </small>
                </div>
                <button type="button" className="delivery-btn" onClick={() => handleAcceptOrder(order.id)}>
                  Accept &amp; Deliver
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {(deliveryTab === "all" || deliveryTab === "active") && (
      <section className="delivery-section">
        <h2>Active &amp; Recent Deliveries ({deliveries.length})</h2>
        {deliveries.length === 0 ? (
          <p className="delivery-empty">No deliveries assigned yet.</p>
        ) : (
          <div className="delivery-cards">
            {deliveries.map((d) => (
              <div key={d.id} className="delivery-card">
                <div>
                  <strong>Delivery #{d.id} · Order #{d.orderId}</strong>
                  <p>Status: <span className="delivery-status">{d.status}</span></p>
                  <small>{d.route?.origin} → {d.route?.destination} (~{d.route?.estimatedMinutes} min)</small>
                </div>
                <div className="delivery-actions">
                  {d.status === "ASSIGNED" && (
                    <button type="button" className="delivery-btn" onClick={() => handleAdvanceStatus(d.id, "PICKED_UP")}>
                      Mark Picked Up
                    </button>
                  )}
                  {(d.status === "ASSIGNED" || d.status === "PICKED_UP") && (
                    <button type="button" className="delivery-btn" onClick={() => handleAdvanceStatus(d.id, "IN_TRANSIT")}>
                      Out in Transit
                    </button>
                  )}
                  {(d.status === "ASSIGNED" || d.status === "PICKED_UP" || d.status === "IN_TRANSIT") && (
                    <button type="button" className="delivery-btn done inline-icon-text" onClick={() => handleAdvanceStatus(d.id, "DELIVERED")}>
                      <IconCheck size={15} />
                      <span>Mark Delivered</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
