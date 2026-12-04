// Pure validation for picker payloads (easy to unit-test: no Express, no MongoDB).
import { badRequest } from "./httpError.js";

export function validatePicker(body, darkStores, { partial = false } = {}) {
  const { name, darkStoreId, active } = body ?? {};
  const out = {};
  if (name !== undefined || !partial) {
    if (typeof name !== "string" || !name.trim()) throw badRequest("name is required");
    out.name = name.trim();
  }
  if (darkStoreId !== undefined || !partial) {
    if (!darkStores.some((s) => s.id === darkStoreId)) throw badRequest("darkStoreId does not exist");
    out.darkStoreId = darkStoreId;
  }
  if (active !== undefined) {
    if (typeof active !== "boolean") throw badRequest("active must be a boolean");
    out.active = active;
  }
  return out;
}