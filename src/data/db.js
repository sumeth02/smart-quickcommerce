// In-memory database shared by every module.
// Products moved to MongoDB Atlas in Lab 7 (src/models/product.model.js);
// dark stores, inventory, orders and payments are still kept here for now.
// Each collection is a plain array; resetDb() restores the seed (used by tests).
// Team modules (auth, inventory alerts, picker, riders, deliveries, fees) add
// their own collections here.

import { seedDarkStores, seedInventory } from "./seed.js";

export const defaultFeeConfig = {
  baseFee: 1.99,
  smallCartThreshold: 15,
  smallCartFee: 1.5,
  freeDeliveryThreshold: 30,
  maxMultiplier: 2
};

export const feeConfig = { ...defaultFeeConfig };

export const db = {
  darkStores: [],
  inventory: [],
  orders: [],
  payments: [],
  customers: [],
  feeRules: [],
  inventoryAlerts: [],
  replenishments: [],
  pickers: [],
  pickTasks: [],
  riders: [],
  deliveries: []
};

export function resetDb() {
  Object.assign(feeConfig, defaultFeeConfig);
  db.darkStores = seedDarkStores();
  let pickerId = 1;
  db.pickers = db.darkStores.flatMap((store) =>
    [1, 2].map((n) => ({ id: pickerId++, name: `Picker ${n} (${store.name})`, darkStoreId: store.id, active: true }))
  );
  db.pickTasks = [];
  let riderId = 1;
  db.riders = db.darkStores.flatMap((store) =>
    [1, 2].map((n) => ({
      id: riderId++,
      name: `Rider ${n} (${store.name})`,
      darkStoreId: store.id,
      vehicle: n === 1 ? "e-bike" : "scooter",
      status: "AVAILABLE"
    }))
  );
  db.deliveries = [];
  db.inventory = seedInventory();
  db.orders = [];
  db.payments = [];
  db.customers = [];
  db.feeRules = [];
  db.inventoryAlerts = [];
  db.replenishments = [];
}

export function nextId(collection) {
  if (!collection || collection.length === 0) return 1;
  return collection.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

resetDb();