import { useCallback, useEffect, useState } from "react";
import { api, getCurrentCustomer } from "../api.js";
import "./DeliveryPage.css";

export default function DeliveryPage() {
  const currentUser = getCurrentCustomer();
  const [riders, setRiders] = useState([]);
  const [selectedRiderId, setSelectedRiderId] = useState("");
  const [packedOrders, setPackedOrders] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [riderList, packedList, deliveryList] = await Promise.all([
        api.riders(),
        api.ordersByStatus("PACKED"),
        api.deliveries()
      ]);
      setRiders(riderList);
      setPackedOrders(packedList);
      setDeliveries(deliveryList);
      if (riderList.length > 0 && !selectedRiderId) {
        setSelectedRiderId(String(riderList[0].id));
      }
    } catch (err) {
      setError(err.message || "Failed to load delivery queue");
    } finally {
      setLoading(false);
    }
  }, [selectedRiderId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAcceptOrder = async (orderId) => {
    setError("");
    setSuccess("");
    try {
      await api.createDelivery({
        orderId,
        riderId: selectedRiderId ? Number(selectedRiderId) : undefined
      });
      setSuccess(`Assigned order #${orderId} for delivery.`);
      await loadAll();
    } catch (err) {
      setError(err.message || "Could not claim delivery");
    }
  };

  const handleAdvanceStatus = async (deliveryId, nextStatus) => {
    setError("");
    setSuccess("");
    try {
      await api.updateDeliveryStatus(deliveryId, nextStatus);
      setSuccess(`Delivery #${deliveryId} updated to ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(err.message || "Could not update delivery status");
    }
  };

  const handleRiderStatusChange = async (status) => {
    if (!selectedRiderId) return;
    setError("");
    try {
      await api.updateRiderStatus(Number(selectedRiderId), status);
      await loadAll();
    } catch (err) {
      setError(err.message || "Failed to update rider status");
    }
  };

  const selectedRider = riders.find((r) => String(r.id) === String(selectedRiderId));

  return (
    <div className="delivery-page">
      <div className="delivery-header">
        <div>
          <h1>🚚 Delivery Partner Dashboard</h1>
          <p>Signed in as <strong>{currentUser?.name}</strong> ({currentUser?.role})</p>
        </div>
        <div className="rider-controls">
          <label>
            <span>Rider Profile</span>
            <select value={selectedRiderId} onChange={(e) => setSelectedRiderId(e.target.value)}>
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

      <section className="delivery-section">
        <h2>Ready for Pickup (Packed Orders: {packedOrders.length})</h2>
        {loading ? (
          <p>Loading packed orders…</p>
        ) : packedOrders.length === 0 ? (
          <p className="delivery-empty">No packed orders waiting for pickup right now.</p>
        ) : (
          <div className="delivery-cards">
            {packedOrders.map((order) => (
              <div key={order.id} className="delivery-card">
                <div>
                  <strong>Order #{order.id}</strong>
                  <p>{order.items?.length || 0} item(s) · €{Number(order.total || 0).toFixed(2)}</p>
                  <small>Store #{order.darkStoreId}</small>
                </div>
                <button type="button" className="delivery-btn" onClick={() => handleAcceptOrder(order.id)}>
                  Pick Up &amp; Deliver
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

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
                  {d.status === "PICKED_UP" && (
                    <button type="button" className="delivery-btn" onClick={() => handleAdvanceStatus(d.id, "IN_TRANSIT")}>
                      Out in Transit
                    </button>
                  )}
                  {(d.status === "ASSIGNED" || d.status === "PICKED_UP" || d.status === "IN_TRANSIT") && (
                    <button type="button" className="delivery-btn done" onClick={() => handleAdvanceStatus(d.id, "DELIVERED")}>
                      Mark Delivered ✓
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
