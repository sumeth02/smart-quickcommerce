// In-memory database shared by every module.
// Each collection is a plain array; resetDb() restores the seed (used by tests).
// Team modules (auth, inventory alerts, picker, riders, deliveries, fees) add
// their own collections here.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seedDarkStores, seedProducts, seedInventory, seedCustomers } from "./seed.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.resolve(__dirname, "../../store.data.json");

function isVitest() {
  return (
    process.env.NODE_ENV === "test" ||
    process.env.VITEST === "true" ||
    Boolean(process.env.VITEST_WORKER_ID)
  );
}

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
  products: [],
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
  db.products = seedProducts();
  db.inventory = seedInventory();
  db.orders = [];
  db.payments = [];
  db.customers = seedCustomers();
  db.feeRules = [];
  db.inventoryAlerts = [];
  db.replenishments = [];
}

export function saveDbToFile() {
  if (isVitest()) return;
  try {
    const payload = {
      customers: db.customers,
      products: db.products,
      inventory: db.inventory
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), "utf8");
  } catch (err) {
    console.error("[db] failed to save to file:", err.message);
  }
}

export function loadDbFromFile() {
  if (isVitest()) return;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const content = fs.readFileSync(DATA_FILE, "utf8");
      const data = JSON.parse(content);
      if (Array.isArray(data.customers) && data.customers.length > 0) {
        db.customers = data.customers;
      }
      if (Array.isArray(data.products) && data.products.length > 0) {
        db.products = data.products;
      }
      if (Array.isArray(data.inventory) && data.inventory.length > 0) {
        db.inventory = data.inventory;
      }
    }
  } catch (err) {
    console.error("[db] failed to load from file:", err.message);
  }
}

export function nextId(collection) {
  if (!collection || collection.length === 0) return 1;
  return collection.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

resetDb();
loadDbFromFile();