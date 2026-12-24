import { describe, it, expect, beforeEach } from "vitest";
import { api } from "./helpers.js";
import { resetDb } from "../src/data/db.js";
import { signToken } from "../src/services/authService.js";

describe("Authentication & Customers API (SCRUM-38)", () => {
  beforeEach(() => {
    resetDb();
  });

  describe("POST /api/auth/register", () => {
    it("registers a new customer with role customer and returns 201 without passwordHash", async () => {
      const res = await api().post("/api/auth/register").send({
        name: "Joseph Rayar",
        email: "Joseph@Example.com",
        password: "password123",
        phone: "+33600000000",
        address: "12 Avenue Léonard de Vinci, Courbevoie"
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeTruthy();
      expect(res.body.customer).toMatchObject({
        id: 2,
        name: "Joseph Rayar",
        email: "joseph@example.com",
        role: "customer",
        isOwner: false,
        phone: "+33600000000",
        address: "12 Avenue Léonard de Vinci, Courbevoie"
      });
      expect(res.body.customer).not.toHaveProperty("passwordHash");
    });

    it("rejects missing name, invalid email, and short password with 400", async () => {
      const noName = await api().post("/api/auth/register").send({
        email: "valid@example.com",
        password: "password123"
      });
      expect(noName.status).toBe(400);

      const badEmail = await api().post("/api/auth/register").send({
        name: "Test",
        email: "not-an-email",
        password: "password123"
      });
      expect(badEmail.status).toBe(400);

      const shortPass = await api().post("/api/auth/register").send({
        name: "Test",
        email: "valid@example.com",
        password: "short"
      });
      expect(shortPass.status).toBe(400);
    });

    it("rejects duplicate email with 409", async () => {
      await api().post("/api/auth/register").send({
        name: "First User",
        email: "dup@example.com",
        password: "password123"
      });

      const res = await api().post("/api/auth/register").send({
        name: "Second User",
        email: "DUP@example.com",
        password: "password456"
      });
      expect(res.status).toBe(409);
    });
  });

  describe("POST /api/auth/login", () => {
    beforeEach(async () => {
      await api().post("/api/auth/register").send({
        name: "Alice",
        email: "alice@example.com",
        password: "secretPassword"
      });
    });

    it("logs in with valid credentials and returns customer + token", async () => {
      const res = await api().post("/api/auth/login").send({
        email: "alice@example.com",
        password: "secretPassword"
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeTruthy();
      expect(res.body.customer.email).toBe("alice@example.com");
      expect(res.body.customer).not.toHaveProperty("passwordHash");
    });

    it("returns 401 on wrong password or unknown email, and 400 on missing fields", async () => {
      const wrongPass = await api().post("/api/auth/login").send({
        email: "alice@example.com",
        password: "wrongPassword"
      });
      expect(wrongPass.status).toBe(401);

      const unknown = await api().post("/api/auth/login").send({
        email: "nobody@example.com",
        password: "secretPassword"
      });
      expect(unknown.status).toBe(401);

      const missing = await api().post("/api/auth/login").send({ email: "alice@example.com" });
      expect(missing.status).toBe(400);
    });
  });

  describe("GET /api/auth/me", () => {
    it("returns the current customer when given a valid Bearer token", async () => {
      const reg = await api().post("/api/auth/register").send({
        name: "Bob",
        email: "bob@example.com",
        password: "password123"
      });

      const res = await api()
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${reg.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: reg.body.customer.id, email: "bob@example.com" });
      expect(res.body).not.toHaveProperty("passwordHash");
    });

    it("returns 401 without token, with garbled token, or with expired token", async () => {
      const noToken = await api().get("/api/auth/me");
      expect(noToken.status).toBe(401);

      const garbled = await api()
        .get("/api/auth/me")
        .set("Authorization", "Bearer not.a.real.token");
      expect(garbled.status).toBe(401);

      const expiredToken = signToken({ id: 1, email: "x@y.com" }, { expiresInSeconds: -5 });
      const expired = await api()
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${expiredToken}`);
      expect(expired.status).toBe(401);
    });

    it("returns 404 if the token refers to a deleted customer", async () => {
      const ghostToken = signToken({ id: 999, email: "ghost@example.com" });
      const res = await api()
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${ghostToken}`);
      expect(res.status).toBe(404);
    });
  });

  describe("/api/customers CRUD", () => {
    const adminToken = signToken({ id: 1, email: "contact@josephrayar.me", role: "admin", isOwner: true });
    const secondaryAdminToken = signToken({ id: 99, email: "other-admin@example.com", role: "admin", isOwner: false });
    const customerToken = signToken({ id: 2, email: "customer@example.com", role: "customer", isOwner: false });

    it("requires admin authentication for GET /api/customers", async () => {
      // 401 without auth
      const noAuth = await api().get("/api/customers");
      expect(noAuth.status).toBe(401);

      // 403 for non-admin customer
      const forbidden = await api()
        .get("/api/customers")
        .set("Authorization", `Bearer ${customerToken}`);
      expect(forbidden.status).toBe(403);
    });

    it("allows only the owner account to create admin/staff accounts, edit info, and assign roles", async () => {
      // Non-owner admin cannot create, edit, or delete users (403)
      const nonOwnerCreate = await api()
        .post("/api/customers")
        .set("Authorization", `Bearer ${secondaryAdminToken}`)
        .send({
          name: "Sneaky Admin",
          email: "sneaky@example.com",
          password: "password123",
          role: "admin"
        });
      expect(nonOwnerCreate.status).toBe(403);

      // Owner can create admin, delivery, and manager accounts with full details
      const createdDelivery = await api()
        .post("/api/customers")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Alex Rider",
          email: "alex@example.com",
          password: "password123",
          phone: "0611223344",
          address: "5 Rue de la Roquette, Paris",
          role: "delivery"
        });
      expect(createdDelivery.status).toBe(201);
      expect(createdDelivery.body).toMatchObject({
        name: "Alex Rider",
        email: "alex@example.com",
        phone: "0611223344",
        address: "5 Rue de la Roquette, Paris",
        role: "delivery",
        isOwner: false
      });

      const createdManager = await api()
        .post("/api/customers")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Sam Manager",
          email: "sam@example.com",
          password: "password123",
          role: "manager"
        });
      expect(createdManager.status).toBe(201);
      expect(createdManager.body.role).toBe("manager");

      const createdAdmin = await api()
        .post("/api/customers")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Second Admin",
          email: "admin2@example.com",
          password: "password123",
          role: "admin"
        });
      expect(createdAdmin.status).toBe(201);
      expect(createdAdmin.body.role).toBe("admin");
      expect(createdAdmin.body.isOwner).toBe(false);

      // Non-owner admin cannot edit or delete another user
      const nonOwnerEdit = await api()
        .put(`/api/customers/${createdDelivery.body.id}`)
        .set("Authorization", `Bearer ${secondaryAdminToken}`)
        .send({ role: "admin" });
      expect(nonOwnerEdit.status).toBe(403);

      const nonOwnerDelete = await api()
        .delete(`/api/customers/${createdDelivery.body.id}`)
        .set("Authorization", `Bearer ${secondaryAdminToken}`);
      expect(nonOwnerDelete.status).toBe(403);

      // Owner cannot demote or delete themselves
      const demoteSelf = await api()
        .put("/api/customers/1")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ role: "customer" });
      expect(demoteSelf.status).toBe(400);

      const deleteSelf = await api()
        .delete("/api/customers/1")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(deleteSelf.status).toBe(400);

      // Validation errors on POST /api/customers
      expect(
        (await api().post("/api/customers").set("Authorization", `Bearer ${adminToken}`).send({
          name: "Bad Role",
          email: "badrole@example.com",
          password: "password123",
          role: "superuser"
        })).status
      ).toBe(400);
    });

    it("lists, gets, updates, and deletes customers without leaking passwordHash", async () => {
      const c1 = await api().post("/api/auth/register").send({
        name: "User One",
        email: "one@example.com",
        password: "password123"
      });
      const c2 = await api().post("/api/auth/register").send({
        name: "User Two",
        email: "two@example.com",
        password: "password123"
      });

      // GET / as admin (seeded admin + 2 registered users = 3)
      const list = await api()
        .get("/api/customers")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(list.status).toBe(200);
      expect(list.body).toHaveLength(3);
      expect(list.body[0]).not.toHaveProperty("passwordHash");
      expect(list.body.every((u) => !u.passwordHash)).toBe(true);

      // GET /:id
      const one = await api().get(`/api/customers/${c1.body.customer.id}`);
      expect(one.status).toBe(200);
      expect(one.body.name).toBe("User One");

      // PUT /:id as owner (updating details + role)
      const updated = await api()
        .put(`/api/customers/${c1.body.customer.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "User One Updated",
          phone: "0699999999",
          address: "20 Rue Lafayette, Paris",
          email: "one.new@example.com",
          role: "delivery"
        });
      expect(updated.status).toBe(200);
      expect(updated.body).toMatchObject({
        name: "User One Updated",
        phone: "0699999999",
        address: "20 Rue Lafayette, Paris",
        email: "one.new@example.com",
        role: "delivery"
      });

      // PUT /:id validation & duplicate email conflict
      const badUpdate = await api()
        .put(`/api/customers/${c1.body.customer.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "   " });
      expect(badUpdate.status).toBe(400);

      const badEmail = await api()
        .put(`/api/customers/${c1.body.customer.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ email: "invalid" });
      expect(badEmail.status).toBe(400);

      const conflictUpdate = await api()
        .put(`/api/customers/${c1.body.customer.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ email: c2.body.customer.email });
      expect(conflictUpdate.status).toBe(409);

      // DELETE /:id as owner
      const del = await api()
        .delete(`/api/customers/${c1.body.customer.id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(del.status).toBe(204);

      const afterDel = await api().get(`/api/customers/${c1.body.customer.id}`);
      expect(afterDel.status).toBe(404);
    });

    it("supports admin mustChangePassword flag and POST /api/auth/change-password flow", async () => {
      const created = await api()
        .post("/api/customers")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Temp Pass User",
          email: "temppass@example.com",
          password: "oldPassword123",
          role: "delivery",
          mustChangePassword: true
        });
      expect(created.status).toBe(201);
      expect(created.body.mustChangePassword).toBe(true);

      const loginRes = await api().post("/api/auth/login").send({
        email: "temppass@example.com",
        password: "oldPassword123"
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.customer.mustChangePassword).toBe(true);

      const wrongOld = await api()
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${loginRes.body.token}`)
        .send({ currentPassword: "wrongOldPassword", newPassword: "newPassword456" });
      expect(wrongOld.status).toBe(401);

      const samePass = await api()
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${loginRes.body.token}`)
        .send({ currentPassword: "oldPassword123", newPassword: "oldPassword123" });
      expect(samePass.status).toBe(400);

      const changed = await api()
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${loginRes.body.token}`)
        .send({ currentPassword: "oldPassword123", newPassword: "newPassword456" });
      expect(changed.status).toBe(200);
      expect(changed.body.customer.mustChangePassword).toBe(false);

      const newLogin = await api().post("/api/auth/login").send({
        email: "temppass@example.com",
        password: "newPassword456"
      });
      expect(newLogin.status).toBe(200);
      expect(newLogin.body.customer.mustChangePassword).toBe(false);
    });
  });
});