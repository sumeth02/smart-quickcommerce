// The server must start with seed data even when no test calls resetDb().
// Products live in MongoDB since Lab 7, so the in-memory inventory is checked against the product seed.
import { db, ensureInventoryForProducts, resetDb } from "../../src/data/db.js";
import { seedExtendedCatalog, seedProducts } from "../../src/data/seed.js";

const EXPECTED_CATEGORIES = [
  "Fruits & Vegetables",
  "Dairy & Eggs",
  "Bakery",
  "Pantry",
  "Beverages",
  "Snacks",
  "Household"
];

describe("db seed on startup", () => {
  it("loads dark stores and inventory when imported", () => {
    expect(db.darkStores.length).toBeGreaterThan(0);
    expect(seedProducts().length).toBeGreaterThan(0);
    expect(seedProducts().every((p) => typeof p.imageUrl === "string" && p.imageUrl.startsWith("https://"))).toBe(true);
    expect(db.inventory.length).toBe(db.darkStores.length * seedProducts().length);
  });

  it("provides 100 unique Lidl/Monoprix grocery products in each of the 7 categories", () => {
    const extended = seedExtendedCatalog();
    expect(extended).toHaveLength(700);
    expect(
      extended.every(
        (p) =>
          typeof p.name === "string" &&
          p.name.trim().length > 0 &&
          typeof p.price === "number" &&
          p.price > 0 &&
          typeof p.imageUrl === "string" &&
          p.imageUrl.startsWith("https://")
      )
    ).toBe(true);

    for (const category of EXPECTED_CATEGORIES) {
      const items = extended.filter((p) => p.category === category);
      expect(items).toHaveLength(100);
    }

    const uniqueNames = new Set(extended.map((p) => p.name.trim().toLowerCase()));
    expect(uniqueNames.size).toBe(extended.length);
  });

  it("populates in-stock inventory rows for extended product IDs without duplicating existing rows", () => {
    resetDb();
    const initialCount = db.inventory.length;
    const added = ensureInventoryForProducts([1, 21, 22]);
    expect(added).toBe(2 * db.darkStores.length);
    expect(db.inventory.length).toBe(initialCount + 2 * db.darkStores.length);
    expect(db.inventory.filter((r) => r.productId === 21).every((r) => r.quantity >= 10)).toBe(true);
  });
});
