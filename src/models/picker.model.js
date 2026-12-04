// Picker model (Lab 7 §3) — stored in the "pickers" collection on MongoDB Atlas.
//
// A numeric `id` (1, 2, 3 …) is kept next to Mongo's `_id` because the picker app,
// the orders and the React client reference pickers by that number.
import mongoose from "mongoose";

const pickerSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true },
    name: { type: String, required: true, trim: true },
    darkStoreId: { type: Number, required: true },
    active: { type: Boolean, default: true }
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

// pre("validate"): give every new picker the next numeric id (max + 1).
pickerSchema.pre("validate", async function assignNumericId() {
  if (this.isNew && this.id == null) {
    const last = await this.constructor.findOne().sort({ id: -1 }).select("id").lean();
    this.id = (last?.id ?? 0) + 1;
  }
});

// ---------- Query helpers ----------
// Usage: Picker.find().byStore(2)

pickerSchema.query.byStore = function byStore(darkStoreId) {
  return darkStoreId === undefined ? this : this.where({ darkStoreId });
};

// ---------- Statics ----------

pickerSchema.statics.findByNumericId = function findByNumericId(id) {
  return this.findOne({ id });
};

/** Two pickers per dark store, same names as the old in-memory seed. */
pickerSchema.statics.seedData = function seedData(darkStores) {
  let id = 1;
  return darkStores.flatMap((store) =>
    [1, 2].map((n) => ({ id: id++, name: `Picker ${n} (${store.name})`, darkStoreId: store.id, active: true }))
  );
};

/** Wipes the collection and reloads the seed pickers (used by tests). */
pickerSchema.statics.resetToSeed = async function resetToSeed(darkStores) {
  await this.deleteMany({});
  await this.insertMany(this.seedData(darkStores));
};

/** Loads the seed pickers when the collection is empty. */
pickerSchema.statics.seedIfEmpty = async function seedIfEmpty(darkStores) {
  if ((await this.estimatedDocumentCount()) === 0) {
    await this.insertMany(this.seedData(darkStores));
  }
};

export default mongoose.model("Picker", pickerSchema, "pickers");