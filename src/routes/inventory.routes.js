// Inventory management and low-stock alerts (SCRUM-40) backed by MongoDB.
import express from "express";
import { db } from "../data/db.js";
import { badRequest, conflict, notFound, parseId } from "../utils/httpError.js";
import { checkLowStock } from "../services/alertService.js";
import { scheduleGitHubSync } from "../services/githubSyncService.js";
import Product from "../models/product.model.js";
import Inventory from "../models/inventory.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

const isNonNegativeInt = (v) => Number.isInteger(v) && v >= 0;

async function findRowOr404(id) {
  const row = await Inventory.findByNumericId(id);
  if (!row) throw notFound("Inventory row not found");
  return row;
}

// GET /api/inventory?darkStoreId=1&productId=2&lowStock=true
router.get("/", asyncHandler(async (req, res) => {
  const { darkStoreId, productId, lowStock } = req.query;
  const filter = {};
  if (darkStoreId) filter.darkStoreId = Number(darkStoreId);
  if (productId) filter.productId = Number(productId);
  if (lowStock === "true") {
    filter.$expr = { $lte: ["$quantity", "$lowStockThreshold"] };
  }
  const rows = await Inventory.find(filter).sort({ id: 1 });
  res.json(rows);
}));

// Alerts: declared before /:id so "alerts" is not read as an id.
router.get("/alerts", (req, res) => {
  const { status } = req.query;
  if (status && !["OPEN", "RESOLVED"].includes(status)) {
    throw badRequest("status must be OPEN or RESOLVED");
  }
  res.json(status ? db.inventoryAlerts.filter((a) => a.status === status) : db.inventoryAlerts);
});

router.put("/alerts/:id/resolve", (req, res) => {
  const id = parseId(req.params.id);
  const alert = db.inventoryAlerts.find((a) => a.id === id);
  if (!alert) throw notFound("Alert not found");
  alert.status = "RESOLVED";
  scheduleGitHubSync("alert-resolve");
  res.json(alert);
});

router.get("/:id", asyncHandler(async (req, res) => {
  res.json(await findRowOr404(parseId(req.params.id)));
}));

router.post("/", asyncHandler(async (req, res) => {
  const { darkStoreId, productId, quantity = 0, lowStockThreshold = 5 } = req.body ?? {};
  if (!db.darkStores.some((s) => s.id === darkStoreId)) throw badRequest("darkStoreId does not exist");
  if (!Number.isInteger(productId) || !(await Product.exists({ id: productId }))) throw badRequest("productId does not exist");
  if (!isNonNegativeInt(quantity)) throw badRequest("quantity must be an integer >= 0");
  if (!isNonNegativeInt(lowStockThreshold)) throw badRequest("lowStockThreshold must be an integer >= 0");
  if (await Inventory.exists({ darkStoreId, productId })) {
    throw conflict("Inventory row already exists for this store and product");
  }
  const row = await Inventory.create({ darkStoreId, productId, quantity, lowStockThreshold });
  checkLowStock(row);
  scheduleGitHubSync("inventory-create");
  res.status(201).json(row);
}));

router.put("/:id", asyncHandler(async (req, res) => {
  const row = await findRowOr404(parseId(req.params.id));
  const { quantity, lowStockThreshold } = req.body ?? {};
  if (quantity !== undefined) {
    if (!isNonNegativeInt(quantity)) throw badRequest("quantity must be an integer >= 0");
    row.quantity = quantity;
  }
  if (lowStockThreshold !== undefined) {
    if (!isNonNegativeInt(lowStockThreshold)) throw badRequest("lowStockThreshold must be an integer >= 0");
    row.lowStockThreshold = lowStockThreshold;
  }
  await row.save();
  checkLowStock(row);
  scheduleGitHubSync("inventory-update");
  res.json(row);
}));

router.patch("/:id/adjust", asyncHandler(async (req, res) => {
  const row = await findRowOr404(parseId(req.params.id));
  const { delta } = req.body ?? {};
  if (!Number.isInteger(delta)) throw badRequest("delta must be an integer");
  if (row.quantity + delta < 0) throw conflict("Stock cannot go below 0");
  row.quantity += delta;
  await row.save();
  checkLowStock(row);
  scheduleGitHubSync("inventory-adjust");
  res.json(row);
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const row = await findRowOr404(id);
  await row.deleteOne();
  for (const alert of db.inventoryAlerts) {
    if (alert.inventoryId === id && alert.status === "OPEN") alert.status = "RESOLVED";
  }
  scheduleGitHubSync("inventory-delete");
  res.status(204).end();
}));

export default router;
