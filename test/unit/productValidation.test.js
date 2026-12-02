// Unit tests (Lab 7 §5): the validation functions alone — no Express, no MongoDB.
import { isValidProduct, validateProduct } from "../../src/utils/productValidation.js";
import { asyncHandler } from "../../src/utils/asyncHandler.js";
import { errorHandler } from "../../src/utils/errorHandler.js";

describe("isValidProduct", () => {
  it("returns true for a valid product object", () => {
    expect(isValidProduct({ name: "Baguette", category: "Bakery", price: 1.1 })).toBe(true);
  });

  it("returns false if the object is missing", () => {
    expect(isValidProduct(undefined)).toBe(false);
  });

  it("returns false if name is missing or blank", () => {
    expect(isValidProduct({ category: "Bakery", price: 1 })).toBe(false);
    expect(isValidProduct({ name: "   ", category: "Bakery", price: 1 })).toBe(false);
  });

  it("returns false if category is not a string", () => {
    expect(isValidProduct({ name: "Baguette", category: 42, price: 1 })).toBe(false);
  });

  it("returns false if price is not a positive number", () => {
    expect(isValidProduct({ name: "Baguette", category: "Bakery", price: "1.10" })).toBe(false);
    expect(isValidProduct({ name: "Baguette", category: "Bakery", price: 0 })).toBe(false);
  });
});

describe("validateProduct", () => {
  it("trims text and rounds the price", () => {
    expect(validateProduct({ name: "  Honey ", category: " Pantry ", price: 4.567 }))
      .toEqual({ name: "Honey", category: "Pantry", price: 4.57 });
  });

  it("keeps optional unit, emoji, and imageUrl as trimmed strings", () => {
    const out = validateProduct({
      name: "Honey",
      category: "Pantry",
      price: 4,
      unit: 250,
      emoji: "🍯",
      imageUrl: " https://example.com/honey.png "
    });
    expect(out).toMatchObject({ unit: "250", emoji: "🍯", imageUrl: "https://example.com/honey.png" });
    expect(() => validateProduct({ name: "Honey", category: "Pantry", price: 4, imageUrl: 123 })).toThrow(
      "imageUrl must be a string"
    );
  });

  it("throws a 400 error for a missing required field", () => {
    expect(() => validateProduct({ category: "Pantry", price: 1 })).toThrow("name is required");
    expect(() => validateProduct({ name: "x", price: 1 })).toThrow("category is required");
    const err = (() => {
      try {
        validateProduct({ name: "x", category: "y", price: -1 });
      } catch (e) {
        return e;
      }
    })();
    expect(err).toMatchObject({ status: 400, message: "price must be a positive number" });
  });

  it("in partial mode (PUT) only checks the fields that are sent", () => {
    expect(validateProduct({ price: 2.5 }, { partial: true })).toEqual({ price: 2.5 });
    expect(validateProduct(undefined, { partial: true })).toEqual({});
    expect(() => validateProduct({ name: "" }, { partial: true })).toThrow("name is required");
  });
});

describe("asyncHandler", () => {
  it("forwards a rejected promise to next()", async () => {
    const boom = new Error("async failure");
    let received;
    await asyncHandler(async () => { throw boom; })({}, {}, (err) => { received = err; });
    expect(received).toBe(boom);
  });
});

describe("errorHandler with Mongoose errors", () => {
  it("maps ValidationError and CastError to 400", () => {
    for (const name of ["ValidationError", "CastError"]) {
      const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
      errorHandler({ name, message: "bad input" }, {}, res, () => {});
      expect(res.code).toBe(400);
      expect(res.body).toEqual({ error: true, message: "bad input" });
    }
  });
});
