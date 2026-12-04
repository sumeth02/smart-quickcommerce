// Picker staff CRUD (SCRUM-41) — routes only, logic is in the controller.
import express from "express";
import {
  listPickers,
  getPicker,
  createPicker,
  updatePicker,
  deletePicker
} from "../controllers/picker.controller.js";

const router = express.Router();

router.get("/", listPickers);
router.get("/:id", getPicker);
router.post("/", createPicker);
router.put("/:id", updatePicker);
router.delete("/:id", deletePicker);

export default router;