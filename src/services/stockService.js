// Real-time stock synchronisation (SCRUM-20) backed by MongoDB Inventory.
// Checkout reserves stock after verifying every line is available; cancelling an order releases it.

import Inventory from "../models/inventory.model.js";
import { conflict } from "../utils/httpError.js";
import { scheduleGitHubSync } from "./githubSyncService.js";

// Listeners notified after any stock change (low-stock alert module subscribes here).
const listeners = new Set();
export function onStockChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function emit(row) {
  for (const listener of listeners) listener(row);
}

export async function getStockRow(darkStoreId, productId) {
  return Inventory.findOne({ darkStoreId, productId });
}

export async function getAvailableQuantity(darkStoreId, productId) {
  const row = await Inventory.findOne({ darkStoreId, productId }).select("quantity").lean();
  return row?.quantity ?? 0;
}

export async function getStoreStockMap(darkStoreId) {
  const rows = await Inventory.find({ darkStoreId }).select("productId quantity").lean();
  return new Map(rows.map((r) => [r.productId, r.quantity]));
}

/** Throws 409 listing every unavailable line; otherwise decrements all lines. */
export async function reserveStock(darkStoreId, items) {
  const productIds = items.map((i) => i.productId);
  const rows = await Inventory.find({ darkStoreId, productId: { $in: productIds } });
  const byProduct = new Map(rows.map((r) => [r.productId, r]));

  const shortages = items
    .map(({ productId, quantity }) => ({
      productId,
      requested: quantity,
      available: byProduct.get(productId)?.quantity ?? 0
    }))
    .filter((line) => line.available < line.requested);

  if (shortages.length > 0) throw conflict("Some items are out of stock", shortages);

  for (const { productId, quantity } of items) {
    const row = byProduct.get(productId);
    row.quantity -= quantity;
    await row.save();
    emit(row);
  }
  if (items.length > 0) scheduleGitHubSync("order-stock-reserve");
}

export async function releaseStock(darkStoreId, items) {
  const productIds = items.map((i) => i.productId);
  const rows = await Inventory.find({ darkStoreId, productId: { $in: productIds } });
  const byProduct = new Map(rows.map((r) => [r.productId, r]));

  let released = false;
  for (const { productId, quantity } of items) {
    const row = byProduct.get(productId);
    if (row) {
      row.quantity += quantity;
      await row.save();
      emit(row);
      released = true;
    }
  }
  if (released) scheduleGitHubSync("order-stock-release");
}
