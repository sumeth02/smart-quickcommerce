// Thin wrapper around the SQGS REST API.
async function request(path, options = {}) {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };
  const res = await fetch(path, {
    cache: "no-store",
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.message || `Request failed (${res.status})`);
    error.status = res.status;
    error.details = data.details;
    throw error;
  }
  return data;
}

export const api = {
  catalog: ({ lat, lng }) => request(`/api/catalog?lat=${lat}&lng=${lng}`),
  quote: (body) => request("/api/orders/quote", { method: "POST", body }),
  placeOrder: (body) => request("/api/orders", { method: "POST", body }),
  getOrder: (id) => request(`/api/orders/${id}`),
  myOrders: (customerId) => request(`/api/orders?customerId=${encodeURIComponent(customerId)}`),
  cancelOrder: (id) => request(`/api/orders/${id}`, { method: "DELETE" }),
  // Admin / Owner helpers
  fetchAllUsers: () => request("/api/customers"),
  createUser: (data) => request("/api/customers", { method: "POST", body: data }),
  updateUser: (id, data) => request(`/api/customers/${id}`, { method: "PUT", body: data }),
  deleteUser: (id) => request(`/api/customers/${id}`, { method: "DELETE" }),
  fetchProducts: () => request("/api/products"),
  createProduct: (data) => request("/api/products", { method: "POST", body: data }),
  updateProduct: (id, data) => request(`/api/products/${id}`, { method: "PUT", body: data }),
  deleteProduct: (id) => request(`/api/products/${id}`, { method: "DELETE" }),
  fetchInventory: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/inventory${qs ? `?${qs}` : ""}`);
  },
  updateInventory: (id, data) => request(`/api/inventory/${id}`, { method: "PUT", body: data }),
  // Auth (Joseph – SCRUM-38)
  register: (data) => request("/api/auth/register", { method: "POST", body: data }).then(saveSession),
  login: (email, password) => request("/api/auth/login", { method: "POST", body: { email, password } }).then(saveSession),
  changePassword: (currentPassword, newPassword) =>
    request("/api/auth/change-password", { method: "POST", body: { currentPassword, newPassword } }).then(saveSession),
    // Picker (Russine - SCRUM-41)
  darkStores: () => request("/api/darkstores"),
  pickers: (darkStoreId) => request(darkStoreId ? `/api/pickers?darkStoreId=${darkStoreId}` : "/api/pickers"),
  pickerQueue: (darkStoreId) => request(`/api/picker/queue?darkStoreId=${darkStoreId}`),
  pickerTasks: () => request("/api/picker/tasks"),
  claimOrder: (orderId, pickerId) =>
    request(`/api/picker/orders/${orderId}/claim`, { method: "POST", body: { pickerId } }),
  scanItem: (orderId, productId) =>
    request(`/api/picker/orders/${orderId}/scan`, { method: "POST", body: { productId } }),
  packOrder: (orderId) => request(`/api/picker/orders/${orderId}/pack`, { method: "POST" }),
  // Delivery & Riders (Dhruvi - SCRUM-42)
  allOrders: () => request("/api/orders"),
  ordersByStatus: (status) => request(`/api/orders?status=${encodeURIComponent(status)}`),
  riders: () => request("/api/riders"),
  updateRiderStatus: (id, status) => request(`/api/riders/${id}/status`, { method: "PATCH", body: { status } }),
  deliveries: () => request("/api/deliveries"),
  createDelivery: (body) => request("/api/deliveries", { method: "POST", body }),
  updateDeliveryStatus: (id, status) => request(`/api/deliveries/${id}/status`, { method: "PATCH", body: { status } })
};

function saveSession(res) {
  try {
    localStorage.setItem("token", res.token);
    localStorage.setItem("customer", JSON.stringify(res.customer));
  } catch {
    /* storage unavailable */
  }
  return res;
}

export function getCurrentCustomer() {
  try {
    return JSON.parse(localStorage.getItem("customer") || "null");
  } catch {
    return null;
  }
}

export function isOwnerCustomer(customer = getCurrentCustomer()) {
  return Boolean(customer?.isOwner || customer?.email?.toLowerCase() === "contact@josephrayar.me");
}

export function logout() {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("customer");
  } catch {
    /* storage unavailable */
  }
}

// Logged-in customer's id, or a guest id when nobody is logged in.
export function getCustomerId() {
  const customer = getCurrentCustomer();
  if (customer?.id) return `customer-${customer.id}`;
  try {
    let id = localStorage.getItem("sqgs.customerId");
    if (!id) {
      id = `guest-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem("sqgs.customerId", id);
    }
    return id;
  } catch {
    return "guest-session";
  }
}
