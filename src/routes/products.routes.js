// Product catalogue CRUD (admin side of SCRUM-14).
import express from "express";
import { db, nextId, saveDbToFile } from "../data/db.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { badRequest, notFound, parseId } from "../utils/httpError.js";

const router = express.Router();

function validateProduct(body, { partial = false } = {}) {
  const { name, category, price, unit, emoji, imageUrl } = body ?? {};
  const out = {};
  if (name !== undefined || !partial) {
    if (typeof name !== "string" || !name.trim()) throw badRequest("name is required");
    out.name = name.trim();
  }
  if (category !== undefined || !partial) {
    if (typeof category !== "string" || !category.trim()) throw badRequest("category is required");
    out.category = category.trim();
  }
  if (price !== undefined || !partial) {
    if (typeof price !== "number" || !(price > 0)) throw badRequest("price must be a positive number");
    out.price = Math.round(price * 100) / 100;
  }
  if (unit !== undefined) out.unit = String(unit);
  if (emoji !== undefined) out.emoji = String(emoji);
  if (imageUrl !== undefined) {
    if (typeof imageUrl !== "string") throw badRequest("imageUrl must be a string");
    out.imageUrl = imageUrl.trim();
  }
  return out;
}

const findProduct = (id) => {
  const product = db.products.find((p) => p.id === id);
  if (!product) throw notFound("Product not found");
  return product;
};

// GET /api/products?category=Bakery&q=milk
router.get("/", (req, res) => {
  const { category, q } = req.query;
  let products = db.products;
  if (category) products = products.filter((p) => p.category === category);
  if (q) products = products.filter((p) => p.name.toLowerCase().includes(String(q).toLowerCase()));
  res.json(products);
});

router.get("/:id", (req, res) => res.json(findProduct(parseId(req.params.id))));

router.post("/", requireAuth, requireAdmin, (req, res) => {
  const data = validateProduct(req.body);
  const initialQty = req.body?.quantity !== undefined ? Number(req.body.quantity) : 0;
  if (!Number.isInteger(initialQty) || initialQty < 0) {
    throw badRequest("quantity must be a non-negative integer");
  }

  const product = { id: nextId(db.products), unit: "1 pc", emoji: "🛒", imageUrl: "", ...data };
  db.products.push(product);

  // Initialize stock in every dark store with initialQty (defaults to 0).
  for (const store of db.darkStores) {
    db.inventory.push({
      id: nextId(db.inventory),
      darkStoreId: store.id,
      productId: product.id,
      quantity: initialQty,
      lowStockThreshold: 5,
    });
  }
  saveDbToFile();
  res.status(201).json(product);
});

router.put("/:id", requireAuth, requireAdmin, (req, res) => {
  const product = findProduct(parseId(req.params.id));
  Object.assign(product, validateProduct(req.body, { partial: true }));
  saveDbToFile();
  res.json(product);
});

router.delete("/:id", requireAuth, requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  findProduct(id);
  db.products = db.products.filter((p) => p.id !== id);
  db.inventory = db.inventory.filter((r) => r.productId !== id);
  saveDbToFile();
  res.status(204).end();
});

export default router;