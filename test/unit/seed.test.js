// The server must start with seed data even when no test calls resetDb().
// Products and inventory live in MongoDB, so the seed helpers are checked against dark stores.
import { db } from "../../src/data/db.js";
import { seedInventory, seedProducts } from "../../src/data/seed.js";

describe("db seed on startup", () => {
  it("loads dark stores, products seed, and inventory seed", () => {
    expect(db.darkStores.length).toBeGreaterThan(0);
    expect(seedProducts().length).toBeGreaterThan(0);
    expect(seedProducts().every((p) => typeof p.imageUrl === "string" && p.imageUrl.startsWith("https://"))).toBe(true);
    expect(seedInventory().length).toBe(db.darkStores.length * seedProducts().length);
  });
});
