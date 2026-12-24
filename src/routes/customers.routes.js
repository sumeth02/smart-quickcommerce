import express from "express";
import { db, nextId, saveDbToFile } from "../data/db.js";
import { requireAuth, requireAdmin, requireOwner } from "../middleware/auth.js";
import { hashPassword, isOwnerUser, sanitizeCustomer, VALID_ROLES } from "../services/authService.js";
import { badRequest, conflict, notFound, parseId } from "../utils/httpError.js";

const router = express.Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const findCustomer = (id) => {
  const customer = db.customers.find((c) => c.id === id);
  if (!customer) throw notFound("Customer not found");
  return customer;
};

function validateOptionalText(value) {
  return value === null || value === "" ? null : String(value).trim();
}

function validateCustomerUpdate(body, currentCustomer) {
  const { name, email, phone, address, role, password, mustChangePassword } = body ?? {};
  const out = {};

  if (name !== undefined) {
    if (typeof name !== "string" || !name.trim()) throw badRequest("name must be a non-empty string");
    out.name = name.trim();
  }
  if (email !== undefined) {
    if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      throw badRequest("Valid email is required");
    }
    const normalizedEmail = email.trim().toLowerCase();
    const duplicate = db.customers.some((c) => c.email === normalizedEmail && c.id !== currentCustomer.id);
    if (duplicate) throw conflict("Email already registered");
    if (isOwnerUser(currentCustomer) && normalizedEmail !== currentCustomer.email) {
      throw badRequest("Owner email cannot be changed");
    }
    out.email = normalizedEmail;
  }
  if (phone !== undefined) out.phone = validateOptionalText(phone);
  if (address !== undefined) out.address = validateOptionalText(address);

  if (role !== undefined) {
    if (!VALID_ROLES.includes(role)) {
      throw badRequest(`role must be one of: ${VALID_ROLES.join(", ")}`);
    }
    if (isOwnerUser(currentCustomer) && role !== "admin") {
      throw badRequest("Owner account must remain admin");
    }
    out.role = role;
  }

  if (password !== undefined && password !== "") {
    if (typeof password !== "string" || password.length < 8) {
      throw badRequest("password must be at least 8 characters");
    }
    out.passwordHash = hashPassword(password);
  }

  if (mustChangePassword !== undefined) {
    if (typeof mustChangePassword !== "boolean") {
      throw badRequest("mustChangePassword must be a boolean");
    }
    out.mustChangePassword = mustChangePassword;
  }

  return out;
}

// GET /api/customers
router.get("/", requireAuth, requireAdmin, (_req, res) => {
  res.json(db.customers.map(sanitizeCustomer));
});

// POST /api/customers (Owner-only: create user, delivery, manager, or admin account)
router.post("/", requireAuth, requireOwner, (req, res) => {
  const {
    name,
    email,
    password,
    phone,
    address,
    role = "customer",
    mustChangePassword = false
  } = req.body ?? {};

  if (typeof name !== "string" || !name.trim()) {
    throw badRequest("name is required");
  }
  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    throw badRequest("Valid email is required");
  }
  if (typeof password !== "string" || password.length < 8) {
    throw badRequest("password must be at least 8 characters");
  }
  if (!VALID_ROLES.includes(role)) {
    throw badRequest(`role must be one of: ${VALID_ROLES.join(", ")}`);
  }
  if (typeof mustChangePassword !== "boolean") {
    throw badRequest("mustChangePassword must be a boolean");
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (db.customers.some((c) => c.email === normalizedEmail)) {
    throw conflict("Email already registered");
  }

  const account = {
    id: nextId(db.customers),
    name: name.trim(),
    email: normalizedEmail,
    role,
    mustChangePassword,
    phone: phone !== undefined ? validateOptionalText(phone) : null,
    address: address !== undefined ? validateOptionalText(address) : null,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString()
  };

  db.customers.push(account);
  saveDbToFile();
  res.status(201).json(sanitizeCustomer(account));
});

// GET /api/customers/:id
router.get("/:id", (req, res) => {
  const customer = findCustomer(parseId(req.params.id));
  res.json(sanitizeCustomer(customer));
});

// PUT /api/customers/:id (Owner-only: edit user info and assign roles)
router.put("/:id", requireAuth, requireOwner, (req, res) => {
  const customer = findCustomer(parseId(req.params.id));
  Object.assign(customer, validateCustomerUpdate(req.body, customer));
  saveDbToFile();
  res.json(sanitizeCustomer(customer));
});

// DELETE /api/customers/:id (Owner-only)
router.delete("/:id", requireAuth, requireOwner, (req, res) => {
  const id = parseId(req.params.id);
  const customer = findCustomer(id);
  if (isOwnerUser(customer)) {
    throw badRequest("Owner account cannot be deleted");
  }
  db.customers = db.customers.filter((c) => c.id !== id);
  saveDbToFile();
  res.status(204).end();
});

export default router;
