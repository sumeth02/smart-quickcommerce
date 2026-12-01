// Product controller (Lab 7 §4.1): business logic, validation and responses.
// Routes in src/routes/products.routes.js only map endpoints to these functions.
import Product from "../models/product.model.js";
import { db, nextId } from "../data/db.js";
import { notFound, parseId } from "../utils/httpError.js";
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
    const product = await Product.create(validateProduct(req.body));
    // New products start with zero stock in every dark store (inventory is still in memory).
    for (const store of db.darkStores) {
      db.inventory.push({ id: nextId(db.inventory), darkStoreId: store.id, productId: product.id, quantity: 0, lowStockThreshold: 5 });
    }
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
    db.inventory = db.inventory.filter((r) => r.productId !== product.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
