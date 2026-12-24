// Product model (Lab 7 §3) — stored in the "products" collection on MongoDB Atlas.
//
// We keep a numeric `id` (1, 2, 3 …) next to Mongo's `_id` because the in-memory
// inventory, the orders and the React client all reference products by that number.
import mongoose from "mongoose";
import { seedExtendedCatalog, seedProducts } from "../data/seed.js";

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const productSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0.01 },
    unit: { type: String, default: "1 pc" },
    emoji: { type: String, default: "🛒" },
    imageUrl: { type: String, default: "" }
  },
  {
    timestamps: true,
    toJSON: {
      // Hide Mongo internals so the API response keeps the same shape as before.
      transform: (_doc, ret) => {
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

// ---------- Middleware ----------

// pre("validate"): give every new product the next numeric id (max + 1).
productSchema.pre("validate", async function assignNumericId() {
  if (this.isNew && this.id == null) {
    const last = await this.constructor.findOne().sort({ id: -1 }).select("id").lean();
    this.id = (last?.id ?? 0) + 1;
  }
});

// pre("save"): always store prices rounded to the cent.
productSchema.pre("save", function roundPrice() {
  if (this.isModified("price")) this.price = Math.round(this.price * 100) / 100;
});

// ---------- Query helpers ----------
// Usage: Product.find().byCategory("Bakery").search("croiss")

productSchema.query.byCategory = function byCategory(category) {
  return category ? this.where({ category }) : this;
};

productSchema.query.search = function search(text) {
  // Text is escaped so user input cannot inject a regular expression.
  return text ? this.where({ name: { $regex: escapeRegex(text), $options: "i" } }) : this;
};

// ---------- Statics ----------

productSchema.statics.findByNumericId = function findByNumericId(id) {
  return this.findOne({ id });
};

/** Wipes the collection and reloads the 20 seed products (used by tests). */
productSchema.statics.resetToSeed = async function resetToSeed() {
  await this.deleteMany({});
  await this.insertMany(seedProducts());
};

/** Loads seed products and appends missing extended catalog items (skipped in unit/integration tests). */
productSchema.statics.seedIfEmpty = async function seedIfEmpty({
  includeExtended = !(
    process.env.NODE_ENV === "test" ||
    process.env.VITEST === "true" ||
    Boolean(process.env.VITEST_WORKER_ID)
  )
} = {}) {
  const seeds = seedProducts();
  if ((await this.estimatedDocumentCount()) === 0) {
    await this.insertMany(seeds);
  } else {
    await this.bulkWrite(
      seeds
        .filter((p) => p.imageUrl)
        .map((p) => ({
          updateOne: {
            filter: { id: p.id, $or: [{ imageUrl: { $exists: false } }, { imageUrl: "" }] },
            update: { $set: { imageUrl: p.imageUrl } }
          }
        }))
    );
  }

  if (!includeExtended) return;

  const existingDocs = await this.find().select("id name").lean();
  const existingNames = new Set(existingDocs.map((p) => p.name.trim().toLowerCase()));
  let nextNumericId = existingDocs.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;

  const missing = seedExtendedCatalog()
    .filter((item) => item?.name && !existingNames.has(item.name.trim().toLowerCase()))
    .map((item) => ({ ...item, id: nextNumericId++ }));

  if (missing.length > 0) {
    await this.insertMany(missing, { ordered: false });
  }
};

export default mongoose.model("Product", productSchema, "products");
