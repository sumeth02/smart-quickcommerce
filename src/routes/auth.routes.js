import express from "express";
import { db, nextId, saveDbToFile } from "../data/db.js";
import {
  hashPassword,
  verifyPassword,
  signToken,
  sanitizeCustomer,
  isOwnerUser
} from "../services/authService.js";
import { requireAuth } from "../middleware/auth.js";
import { HttpError, badRequest, conflict, notFound } from "../utils/httpError.js";

const router = express.Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/auth/register
router.post("/register", (req, res) => {
  const { name, email, password, phone, address } = req.body ?? {};

  if (typeof name !== "string" || !name.trim()) {
    throw badRequest("name is required");
  }
  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    throw badRequest("Valid email is required");
  }
  if (typeof password !== "string" || password.length < 8) {
    throw badRequest("password must be at least 8 characters");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const exists = db.customers.some((c) => c.email === normalizedEmail);
  if (exists) {
    throw conflict("Email already registered");
  }

  const customer = {
    id: nextId(db.customers),
    name: name.trim(),
    email: normalizedEmail,
    role: "customer",
    phone: typeof phone === "string" && phone.trim() ? phone.trim() : null,
    address: typeof address === "string" && address.trim() ? address.trim() : null,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString()
  };

  db.customers.push(customer);
  saveDbToFile();

  const token = signToken({
    id: customer.id,
    email: customer.email,
    name: customer.name,
    role: customer.role,
    isOwner: isOwnerUser(customer)
  });
  res.status(201).json({ customer: sanitizeCustomer(customer), token });
});

// POST /api/auth/login
router.post("/login", (req, res) => {
  const { email, password } = req.body ?? {};

  if (typeof email !== "string" || typeof password !== "string") {
    throw badRequest("email and password are required");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const customer = db.customers.find((c) => c.email === normalizedEmail);
  if (!customer || !verifyPassword(password, customer.passwordHash)) {
    throw new HttpError(401, "Invalid email or password");
  }

  const token = signToken({
    id: customer.id,
    email: customer.email,
    name: customer.name,
    role: customer.role || "customer",
    isOwner: isOwnerUser(customer)
  });
  res.json({ customer: sanitizeCustomer(customer), token });
});

// GET /api/auth/me
router.get("/me", requireAuth, (req, res) => {
  const customer = db.customers.find((c) => c.id === req.user.id);
  if (!customer) {
    throw notFound("Customer not found");
  }
  res.json(sanitizeCustomer(customer));
});

// POST /api/auth/change-password
router.post("/change-password", requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};

  if (typeof currentPassword !== "string" || !currentPassword) {
    throw badRequest("currentPassword is required");
  }
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    throw badRequest("newPassword must be at least 8 characters");
  }
  if (currentPassword === newPassword) {
    throw badRequest("New password must be different from your current password");
  }

  const customer = db.customers.find((c) => c.id === req.user.id);
  if (!customer) {
    throw notFound("Customer not found");
  }
  if (!verifyPassword(currentPassword, customer.passwordHash)) {
    throw new HttpError(401, "Current password is incorrect");
  }

  customer.passwordHash = hashPassword(newPassword);
  customer.mustChangePassword = false;
  saveDbToFile();

  const token = signToken({
    id: customer.id,
    email: customer.email,
    name: customer.name,
    role: customer.role || "customer",
    isOwner: isOwnerUser(customer)
  });
  res.json({ customer: sanitizeCustomer(customer), token });
});

export default router;