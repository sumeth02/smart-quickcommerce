// Localized inventory browsing (SCRUM-14): products of ONE dark store with live stock.
import express from "express";
import { db } from "../data/db.js";
import Product from "../models/product.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { badRequest, notFound } from "../utils/httpError.js";
import { findNearestStore, isValidCoordinate } from "../utils/geo.js";
import { getStoreStockMap } from "../services/stockService.js";

const router = express.Router();

// GET /api/catalog?storeId=2  or  /api/catalog?lat=48.85&lng=2.37  [&category=...&q=...&inStock=true]
router.get("/", asyncHandler(async (req, res) => {
  const { storeId, lat, lng, category, q, inStock } = req.query;
  let store;
  let distance = null;

  if (storeId !== undefined) {
    store = db.darkStores.find((s) => s.id === Number(storeId));
    if (!store) throw notFound("Dark store not found");
  } else if (lat !== undefined && lng !== undefined) {
    const point = { lat: Number(lat), lng: Number(lng) };
    if (!isValidCoordinate(point.lat, point.lng)) throw badRequest("lat and lng must be valid coordinates");
    const nearest = findNearestStore(db.darkStores, point);
    if (!nearest) throw notFound("No dark store delivers to this location yet");
    store = nearest.store;
    distance = nearest.distanceKm;
  } else {
    throw badRequest("Provide storeId or lat/lng");
  }

  const [docs, stockMap] = await Promise.all([
    Product.find().byCategory(category).search(q).sort({ id: 1 }),
    getStoreStockMap(store.id)
  ]);
  let products = docs.map((doc) => {
    const p = doc.toJSON();
    const stock = stockMap.get(p.id) ?? 0;
    return { ...p, stock, inStock: stock > 0 };
  });
  if (inStock === "true") products = products.filter((p) => p.inStock);

  const categories = await Product.distinct("category");
  res.json({ store: { ...store, distanceKm: distance }, categories, products });
}));

export default router;
