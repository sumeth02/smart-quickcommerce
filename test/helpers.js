import request from "supertest";
import app from "../src/app.js";
import { db, resetDb } from "../src/data/db.js";
import { connectToDb, disconnectFromDb } from "../src/db/mongo.js";
import Product from "../src/models/product.model.js";
import Picker from "../src/models/picker.model.js";

export const api = () => request(app);

// A point ~0.5 km from the Bastille dark store (id 2).
export const NEAR_BASTILLE = { lat: 48.8566, lng: 2.3735 };
// A point far outside every delivery radius (Lyon).
export const FAR_AWAY = { lat: 45.764, lng: 4.8357 };

/**
 * Integration tests: connect to the TEST database (MONGO_TEST_DB, default "sqgs_test"),
 * reset the in-memory data and reload the 20 seed products before every test.
 */
export function useTestDb() {
  beforeAll(async () => {
    await connectToDb(process.env.MONGO_URI, { dbName: process.env.MONGO_TEST_DB || "sqgs_test" });
  });

    beforeEach(async () => {
    resetDb();
    await Product.resetToSeed();
    await Picker.resetToSeed(db.darkStores);
  });

  afterAll(async () => {
    await disconnectFromDb();
  });
}
