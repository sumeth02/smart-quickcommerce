import { describe, it, expect } from "vitest";
import { validatePicker } from "../../src/utils/pickerValidation.js";

const darkStores = [{ id: 1, name: "La Défense" }, { id: 2, name: "Bastille" }];

describe("validatePicker", () => {
  it("accepts a valid picker", () => {
    const result = validatePicker({ name: "Alex", darkStoreId: 1 }, darkStores);
    expect(result).toMatchObject({ name: "Alex", darkStoreId: 1 });
  });

  it("rejects a missing or empty name", () => {
    expect(() => validatePicker({ darkStoreId: 1 }, darkStores)).toThrow();
    expect(() => validatePicker({ name: "   ", darkStoreId: 1 }, darkStores)).toThrow();
  });

  it("rejects an unknown dark store", () => {
    expect(() => validatePicker({ name: "Alex", darkStoreId: 999 }, darkStores)).toThrow();
  });

  it("rejects a non-boolean active field", () => {
    expect(() => validatePicker({ name: "Alex", darkStoreId: 1, active: "yes" }, darkStores)).toThrow();
  });

  it("allows a partial update with only some fields", () => {
    expect(() => validatePicker({ active: false }, darkStores, { partial: true })).not.toThrow();
  });
});