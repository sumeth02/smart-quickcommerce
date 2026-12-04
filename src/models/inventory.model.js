// Inventory model — stored in the "inventories" collection on MongoDB Atlas.
// Keeps numeric `id`, `darkStoreId`, and `productId` matching the existing REST API.
import mongoose from "mongoose";
import { seedInventory } from "../data/seed.js";

const inventorySchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true },
    darkStoreId: { type: Number, required: true, min: 1 },
    productId: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, required: true, min: 0, default: 5 }
  },
  {
    timestamps: true,
    toJSON: {
      // Hide Mongo internals so API responses keep the same shape as before.
      transform: (_doc, ret) => {
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

inventorySchema.index({ darkStoreId: 1, productId: 1 }, { unique: true });

// Assign the next numeric id on creation when none is explicitly provided.
inventorySchema.pre("validate", async function assignNumericId() {
  if (this.isNew && this.id == null) {
    const last = await this.constructor.findOne().sort({ id: -1 }).select("id").lean();
    this.id = (last?.id ?? 0) + 1;
  }
});

inventorySchema.statics.findByNumericId = function findByNumericId(id) {
  return this.findOne({ id });
};

inventorySchema.statics.findByStoreAndProduct = function findByStoreAndProduct(darkStoreId, productId) {
  return this.findOne({ darkStoreId, productId });
};

/** Wipes the collection and reloads the seeded inventory rows (used by tests). */
inventorySchema.statics.resetToSeed = async function resetToSeed() {
  await this.deleteMany({});
  await this.insertMany(seedInventory());
};

/** Loads seeded inventory rows on first startup when the collection is empty. */
inventorySchema.statics.seedIfEmpty = async function seedIfEmpty() {
  if ((await this.estimatedDocumentCount()) === 0) {
    await this.insertMany(seedInventory());
  }
};

const Inventory = mongoose.model("Inventory", inventorySchema);
export default Inventory;
