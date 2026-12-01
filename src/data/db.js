// In-memory database shared by every module.
// Products moved to MongoDB Atlas in Lab 7 (src/models/product.model.js);
// dark stores, inventory, orders and payments are still kept here for now.
// Each collection is a plain array; resetDb() restores the seed (used by tests).
// Team modules (auth, inventory alerts, picker, riders, deliveries, fees) add
// their own collections here.

import { seedDarkStores, seedInventory } from "./seed.js";

export const db = {
  darkStores: [],
  inventory: [],
  orders: [],
  payments: []
};

export function resetDb() {
  db.darkStores = seedDarkStores();
  db.inventory = seedInventory();
  db.orders = [];
  db.payments = [];
}

export function nextId(collection) {
  return collection.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

resetDb();
