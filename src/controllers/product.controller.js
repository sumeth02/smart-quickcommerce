// Product controller (Lab 7 §4.1): business logic, validation and responses.
// Routes in src/routes/products.routes.js only map endpoints to these functions.
import Product from "../models/product.model.js";
import Inventory from "../models/inventory.model.js";
import { db } from "../data/db.js";
import { scheduleGitHubSync } from "../services/githubSyncService.js";
import { badRequest, notFound, parseId } from "../utils/httpError.js";
import { validateProduct } from "../utils/productValidation.js";

async function findProductOr404(rawId) {
  const product = await Product.findByNumericId(parseId(rawId));
  if (!product) throw notFound("Product not found");
  return product;
}

// GET /api/products?category=Bakery&q=milk
export async function listProducts(req, res, next) {
  try {
    const { category, q } = req.query;
    const products = await Product.find().byCategory(category).search(q).sort({ id: 1 });
    res.status(200).json(products);
  } catch (err) {
    next(err);
  }
}

// GET /api/products/:id
export async function getProduct(req, res, next) {
  try {
    res.status(200).json(await findProductOr404(req.params.id));
  } catch (err) {
    next(err);
  }
}

// POST /api/products
export async function createProduct(req, res, next) {
  try {
    const data = validateProduct(req.body);
    const initialQty = req.body?.quantity !== undefined ? Number(req.body.quantity) : 0;
    if (!Number.isInteger(initialQty) || initialQty < 0) {
      throw badRequest("quantity must be a non-negative integer");
    }

    const product = await Product.create(data);
    // Initialize stock in every dark store with initialQty (defaults to 0).
    if (db.darkStores.length > 0) {
      const lastInv = await Inventory.findOne().sort({ id: -1 }).select("id").lean();
      let nextInvId = (lastInv?.id ?? 0) + 1;
      await Inventory.insertMany(
        db.darkStores.map((store) => ({
          id: nextInvId++,
          darkStoreId: store.id,
          productId: product.id,
          quantity: initialQty,
          lowStockThreshold: 5
        }))
      );
    }
    scheduleGitHubSync("product-create");
    res.status(201).json(product);
  } catch (err) {
    next(err);
  }
}

// PUT /api/products/:id (partial update)
export async function updateProduct(req, res, next) {
  try {
    const product = await findProductOr404(req.params.id);
    product.set(validateProduct(req.body, { partial: true }));
    await product.save(); // save() so the pre("save") middleware runs
    scheduleGitHubSync("product-update");
    res.status(200).json(product);
  } catch (err) {
    next(err);
  }
}

// DELETE /api/products/:id — also removes its inventory rows.
export async function deleteProduct(req, res, next) {
  try {
    const product = await findProductOr404(req.params.id);
    await product.deleteOne();
    await Inventory.deleteMany({ productId: product.id });
    scheduleGitHubSync("product-delete");
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
