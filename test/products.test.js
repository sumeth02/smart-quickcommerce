// Integration tests (Lab 7 §5): HTTP request -> route -> controller -> Mongoose model -> MongoDB.
import { api, useTestDb } from "./helpers.js";
import { db } from "../src/data/db.js";
import Product from "../src/models/product.model.js";

useTestDb();

describe("Products API (integration, MongoDB)", () => {
  it("creates a product and then returns it in the list", async () => {
    const createRes = await api().post("/api/products").send({ name: "Honey (250 g)", category: "Pantry", price: 4.5 });
    expect(createRes.status).toBe(201);
    expect(createRes.body).toHaveProperty("id", 21);
    expect(createRes.body).not.toHaveProperty("_id");

    const listRes = await api().get("/api/products");
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body)).toBe(true);
    expect(listRes.body).toHaveLength(21);
    expect(listRes.body.at(-1).name).toBe("Honey (250 g)");

    // It really is stored in MongoDB.
    expect(await Product.countDocuments()).toBe(21);
  });

  it("GET /api/products returns the 20 seed products sorted by id", async () => {
    const res = await api().get("/api/products");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(20);
    expect(res.body[0].id).toBe(1);
  });

  it("filters by category and search text (query helpers)", async () => {
    const byCat = await api().get("/api/products").query({ category: "Bakery" });
    expect(byCat.body).toHaveLength(2);
    expect(byCat.body.every((p) => p.category === "Bakery")).toBe(true);
    const bySearch = await api().get("/api/products").query({ q: "MILK" });
    expect(bySearch.body).toHaveLength(1);
    // Regex characters in the search are treated as plain text.
    expect((await api().get("/api/products").query({ q: ".*" })).body).toHaveLength(0);
  });

  it("GET /api/products/:id returns one product, 404 or 400", async () => {
    expect((await api().get("/api/products/1")).body.name).toMatch(/Bananas/);
    expect((await api().get("/api/products/999")).status).toBe(404);
    expect((await api().get("/api/products/abc")).status).toBe(400);
  });

  it("POST gives the new product zero stock in every dark store", async () => {
    const res = await api().post("/api/products").send({ name: "Honey", category: "Pantry", price: 4.5 });
    const rows = db.inventory.filter((r) => r.productId === res.body.id);
    expect(rows).toHaveLength(db.darkStores.length);
    expect(rows.every((r) => r.quantity === 0)).toBe(true);
    expect(res.body).toMatchObject({ unit: "1 pc", emoji: "🛒" }); // schema defaults
  });

  it("POST validates required fields", async () => {
    expect((await api().post("/api/products").send({ category: "x", price: 1 })).status).toBe(400);
    expect((await api().post("/api/products").send({ name: "x", price: 1 })).status).toBe(400);
    expect((await api().post("/api/products").send({ name: "x", category: "y", price: -2 })).status).toBe(400);
    expect(await Product.countDocuments()).toBe(20);
  });

  it("PUT updates a product partially and the change is saved in MongoDB", async () => {
    const res = await api().put("/api/products/1").send({ price: 2.5, unit: "1.2 kg", emoji: "🍌" });
    expect(res.status).toBe(200);
    expect(res.body.price).toBe(2.5);
    expect(res.body.name).toMatch(/Bananas/);
    expect((await Product.findByNumericId(1)).unit).toBe("1.2 kg");
    expect((await api().put("/api/products/999").send({ price: 1 })).status).toBe(404);
  });

  it("DELETE removes the product and its inventory rows", async () => {
    expect((await api().delete("/api/products/1")).status).toBe(204);
    expect(await Product.findByNumericId(1)).toBeNull();
    expect(db.inventory.some((r) => r.productId === 1)).toBe(false);
    expect((await api().delete("/api/products/1")).status).toBe(404);
  });
});

describe("Product model middleware", () => {
  it("pre('validate') assigns the next numeric id and pre('save') rounds the price", async () => {
    const product = await Product.create({ name: "Test", category: "Pantry", price: 1.23456 });
    expect(product.id).toBe(21);
    expect(product.price).toBe(1.23);
  });

  it("schema validation rejects a product without a category", async () => {
    await expect(Product.create({ name: "No category", price: 1 })).rejects.toThrow(/category/);
  });
});
