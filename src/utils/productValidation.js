// Pure validation for product payloads (no Express, no MongoDB) — unit tested in
// test/unit/productValidation.test.js.
import { badRequest } from "./httpError.js";

/** true/false check, like the lab's isValidDoctor example. */
export function isValidProduct(data) {
  if (!data) return false;
  if (typeof data.name !== "string" || !data.name.trim()) return false;
  if (typeof data.category !== "string" || !data.category.trim()) return false;
  if (typeof data.price !== "number" || !(data.price > 0)) return false;
  return true;
}

/**
 * Returns the cleaned fields, or throws a 400 HttpError.
 * With { partial: true } (PUT) only the fields that are present are checked.
 */
export function validateProduct(body, { partial = false } = {}) {
  const { name, category, price, unit, emoji, imageUrl } = body ?? {};
  const out = {};
  if (name !== undefined || !partial) {
    if (typeof name !== "string" || !name.trim()) throw badRequest("name is required");
    out.name = name.trim();
  }
  if (category !== undefined || !partial) {
    if (typeof category !== "string" || !category.trim()) throw badRequest("category is required");
    out.category = category.trim();
  }
  if (price !== undefined || !partial) {
    if (typeof price !== "number" || !(price > 0)) throw badRequest("price must be a positive number");
    out.price = Math.round(price * 100) / 100;
  }
  if (unit !== undefined) out.unit = String(unit);
  if (emoji !== undefined) out.emoji = String(emoji);
  if (imageUrl !== undefined) {
    if (typeof imageUrl !== "string") throw badRequest("imageUrl must be a string");
    out.imageUrl = imageUrl.trim();
  }
  return out;
}
