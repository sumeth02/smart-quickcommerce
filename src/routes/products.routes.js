// Product catalogue CRUD (admin side of SCRUM-14) — routes only, logic is in the controller.
import express from "express";
import { requireAuth, requireManagerOrAdmin } from "../middleware/auth.js";
import {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct
} from "../controllers/product.controller.js";

const router = express.Router();

router.get("/", listProducts);
router.get("/:id", getProduct);
router.post("/", requireAuth, requireManagerOrAdmin, createProduct);
router.put("/:id", requireAuth, requireManagerOrAdmin, updateProduct);
router.delete("/:id", requireAuth, requireManagerOrAdmin, deleteProduct);

export default router;