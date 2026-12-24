// Integration tests (Lab 7 §5): HTTP request -> route -> controller -> Mongoose model -> MongoDB.
import { api, useTestDb } from "./helpers.js";
import { db } from "../src/data/db.js";
import Product from "../src/models/product.model.js";
import { signToken } from "../src/services/authService.js";

const adminToken = signToken({ id: 1, email: "contact@josephrayar.me", role: "admin" });
const managerToken = signToken({ id: 3, email: "manager@example.com", role: "manager" });
const deliveryToken = signToken({ id: 4, email: "delivery@example.com", role: "delivery" });
const customerToken = signToken({ id: 2, email: "customer@example.com", role: "customer" });

useTestDb();

describe("Products API (integration, MongoDB)", () => {
  it("creates a product and then returns it in the list", async () => {
    const createRes = await api()
      .post("/api/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Honey (250 g)", category: "Pantry", price: 4.5 });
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

  it("rejects non-admin or unauthenticated mutations with 401/403", async () => {
    // Unauthenticated -> 401
    expect((await api().post("/api/products").send({ name: "x", category: "y", price: 1 })).status).toBe(401);
    expect((await api().put("/api/products/1").send({ price: 2 })).status).toBe(401);
    expect((await api().delete("/api/products/1")).status).toBe(401);

    // Customer role -> 403
    const postRes = await api()
      .post("/api/products")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ name: "x", category: "y", price: 1 });
    expect(postRes.status).toBe(403);

    const putRes = await api()
      .put("/api/products/1")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ price: 2 });
    expect(putRes.status).toBe(403);

    const delRes = await api()
      .delete("/api/products/1")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(delRes.status).toBe(403);

    // Delivery role -> 403
    expect(
      (await api().post("/api/products").set("Authorization", `Bearer ${deliveryToken}`).send({ name: "x", category: "y", price: 1 })).status
    ).toBe(403);

    // Store manager role -> allowed to create products (201)
    const mgrCreate = await api()
      .post("/api/products")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ name: "Manager Baguette", category: "Bakery", price: 1.5 });
    expect(mgrCreate.status).toBe(201);
  });

  it("POST gives the new product zero stock in every dark store (or initial quantity)", async () => {
    const res = await api()
      .post("/api/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Honey", category: "Pantry", price: 4.5, imageUrl: "https://example.com/honey.png" });
    expect(res.status).toBe(201);
    expect(res.body.imageUrl).toBe("https://example.com/honey.png");
    const rows = db.inventory.filter((r) => r.productId === res.body.id);
    expect(rows).toHaveLength(db.darkStores.length);
    expect(rows.every((r) => r.quantity === 0)).toBe(true);
    expect(res.body).toMatchObject({ unit: "1 pc", emoji: "🛒" }); // schema defaults

    // With initial quantity
    const resQty = await api()
      .post("/api/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Almonds", category: "Pantry", price: 3.5, quantity: 15 });
    expect(resQty.status).toBe(201);
    const rowsQty = db.inventory.filter((r) => r.productId === resQty.body.id);
    expect(rowsQty.every((r) => r.quantity === 15)).toBe(true);
  });

  it("POST validates required fields, quantity, and imageUrl", async () => {
    expect((await api().post("/api/products").set("Authorization", `Bearer ${adminToken}`).send({ category: "x", price: 1 })).status).toBe(400);
    expect((await api().post("/api/products").set("Authorization", `Bearer ${adminToken}`).send({ name: "x", price: 1 })).status).toBe(400);
    expect((await api().post("/api/products").set("Authorization", `Bearer ${adminToken}`).send({ name: "x", category: "y", price: -2 })).status).toBe(400);
    expect((await api().post("/api/products").set("Authorization", `Bearer ${adminToken}`).send({ name: "x", category: "y", price: 1, quantity: -5 })).status).toBe(400);
    expect((await api().post("/api/products").set("Authorization", `Bearer ${adminToken}`).send({ name: "x", category: "y", price: 1, imageUrl: 123 })).status).toBe(400);
    expect(await Product.countDocuments()).toBe(20);
  });

  it("PUT updates a product partially and the change is saved in MongoDB", async () => {
    const res = await api()
      .put("/api/products/1")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ price: 2.5, unit: "1.2 kg", emoji: "🍌", imageUrl: "https://example.com/banana.jpg" });
    expect(res.status).toBe(200);
    expect(res.body.price).toBe(2.5);
    expect(res.body.imageUrl).toBe("https://example.com/banana.jpg");
    expect(res.body.name).toMatch(/Bananas/);
    expect((await Product.findByNumericId(1)).unit).toBe("1.2 kg");
    expect((await api().put("/api/products/999").set("Authorization", `Bearer ${adminToken}`).send({ price: 1 })).status).toBe(404);
  });

  it("DELETE removes the product and its inventory rows", async () => {
    expect((await api().delete("/api/products/1").set("Authorization", `Bearer ${adminToken}`)).status).toBe(204);
    expect(await Product.findByNumericId(1)).toBeNull();
    expect(db.inventory.some((r) => r.productId === 1)).toBe(false);
    expect((await api().delete("/api/products/1").set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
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
