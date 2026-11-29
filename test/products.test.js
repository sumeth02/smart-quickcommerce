import { api } from "./helpers.js";
import { db, resetDb } from "../src/data/db.js";
import { signToken } from "../src/services/authService.js";

const adminToken = signToken({ id: 1, email: "admin@quickcommerce.local", role: "admin" });
const customerToken = signToken({ id: 2, email: "customer@example.com", role: "customer" });

beforeEach(() => resetDb());

describe("Products API", () => {
  it("GET /api/products returns an array", async () => {
    const res = await api().get("/api/products");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(20);
  });

  it("filters by category and search text", async () => {
    const byCat = await api().get("/api/products").query({ category: "Bakery" });
    expect(byCat.body.every((p) => p.category === "Bakery")).toBe(true);
    const bySearch = await api().get("/api/products").query({ q: "MILK" });
    expect(bySearch.body).toHaveLength(1);
  });

  it("GET /api/products/:id returns one product or 404", async () => {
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
  });

  it("POST creates a product with zero stock in every store (or with initial quantity)", async () => {
    const res = await api()
      .post("/api/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Honey", category: "Pantry", price: 4.5, imageUrl: "https://example.com/honey.png" });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id", 21);
    expect(res.body.imageUrl).toBe("https://example.com/honey.png");
    const rows = db.inventory.filter((r) => r.productId === 21);
    expect(rows).toHaveLength(db.darkStores.length);
    expect(rows.every((r) => r.quantity === 0)).toBe(true);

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
  });

  it("PUT updates a product partially", async () => {
    const res = await api()
      .put("/api/products/1")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ price: 2.5, unit: "1.2 kg", emoji: "🍌", imageUrl: "https://example.com/banana.jpg" });
    expect(res.status).toBe(200);
    expect(res.body.price).toBe(2.5);
    expect(res.body.imageUrl).toBe("https://example.com/banana.jpg");
    expect(res.body.name).toMatch(/Bananas/);
    expect((await api().put("/api/products/999").set("Authorization", `Bearer ${adminToken}`).send({ price: 1 })).status).toBe(404);
  });

  it("DELETE removes the product and its inventory rows", async () => {
    expect((await api().delete("/api/products/1").set("Authorization", `Bearer ${adminToken}`)).status).toBe(204);
    expect(db.inventory.some((r) => r.productId === 1)).toBe(false);
    expect((await api().delete("/api/products/1").set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
  });
});
