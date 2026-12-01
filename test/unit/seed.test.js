// The server must start with seed data even when no test calls resetDb().
// Products live in MongoDB since Lab 7, so the in-memory inventory is checked against the product seed.
import { db } from "../../src/data/db.js";
import { seedProducts } from "../../src/data/seed.js";

describe("db seed on startup", () => {
  it("loads dark stores and inventory when imported", () => {
    expect(db.darkStores.length).toBeGreaterThan(0);
    expect(seedProducts().length).toBeGreaterThan(0);
    expect(db.inventory.length).toBe(db.darkStores.length * seedProducts().length);
  });
});
