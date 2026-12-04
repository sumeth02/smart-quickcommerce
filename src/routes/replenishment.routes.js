// Mother-warehouse replenishment of dark stores (SCRUM-40).
import express from "express";
import { db, nextId } from "../data/db.js";
import { badRequest, conflict, notFound, parseId } from "../utils/httpError.js";
import { checkLowStock } from "../services/alertService.js";
import { scheduleGitHubSync } from "../services/githubSyncService.js";
import Product from "../models/product.model.js";
import Inventory from "../models/inventory.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

const findReplenishment = (id) => {
  const replenishment = db.replenishments.find((r) => r.id === id);
  if (!replenishment) throw notFound("Replenishment not found");
  return replenishment;
};

router.get("/", (_req, res) => res.json(db.replenishments));

router.get("/:id", (req, res) => res.json(findReplenishment(parseId(req.params.id))));

router.post("/", asyncHandler(async (req, res) => {
  const { darkStoreId, items } = req.body ?? {};
  if (!db.darkStores.some((s) => s.id === darkStoreId)) throw badRequest("darkStoreId does not exist");
  if (!Array.isArray(items) || items.length === 0) throw badRequest("items must be a non-empty array");
  // Products live in MongoDB since Lab 7: load the ids that exist in one query.
  const requestedIds = items.map((item) => item?.productId).filter(Number.isInteger);
  const found = await Product.find({ id: { $in: requestedIds } }).select("id").lean();
  const existingIds = new Set(found.map((p) => p.id));
  for (const item of items) {
    if (!existingIds.has(item?.productId)) throw badRequest("productId does not exist");
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw badRequest("quantity must be a positive integer");
    }
  }
  const replenishment = {
    id: nextId(db.replenishments),
    darkStoreId,
    items: items.map(({ productId, quantity }) => ({ productId, quantity })),
    status: "REQUESTED",
    createdAt: new Date().toISOString()
  };
  db.replenishments.push(replenishment);
  scheduleGitHubSync("replenishment-create");
  res.status(201).json(replenishment);
}));

router.put("/:id/ship", (req, res) => {
  const replenishment = findReplenishment(parseId(req.params.id));
  if (replenishment.status !== "REQUESTED") throw conflict("Only a REQUESTED replenishment can be shipped");
  replenishment.status = "SHIPPED";
  replenishment.shippedAt = new Date().toISOString();
  scheduleGitHubSync("replenishment-ship");
  res.json(replenishment);
});

router.put("/:id/receive", asyncHandler(async (req, res) => {
  const replenishment = findReplenishment(parseId(req.params.id));
  if (replenishment.status !== "SHIPPED") throw conflict("Only a SHIPPED replenishment can be received");
  for (const { productId, quantity } of replenishment.items) {
    let row = await Inventory.findByStoreAndProduct(replenishment.darkStoreId, productId);
    if (row) {
      row.quantity += quantity;
      await row.save();
    } else {
      row = await Inventory.create({
        darkStoreId: replenishment.darkStoreId,
        productId,
        quantity,
        lowStockThreshold: 5
      });
    }
    checkLowStock(row);
  }
  replenishment.status = "RECEIVED";
  replenishment.receivedAt = new Date().toISOString();
  scheduleGitHubSync("replenishment-receive");
  res.json(replenishment);
}));

router.delete("/:id", (req, res) => {
  const replenishment = findReplenishment(parseId(req.params.id));
  if (replenishment.status !== "REQUESTED") throw conflict("Only a REQUESTED replenishment can be deleted");
  db.replenishments = db.replenishments.filter((r) => r.id !== replenishment.id);
  scheduleGitHubSync("replenishment-delete");
  res.status(204).end();
});

export default router;