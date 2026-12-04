// Picker controller (Lab 7 §4.1): business logic, validation and responses.
// Routes in src/routes/pickers.routes.js only map endpoints to these functions.
import Picker from "../models/picker.model.js";
import { db } from "../data/db.js";
import { notFound, parseId } from "../utils/httpError.js";
import { validatePicker } from "../utils/pickerValidation.js";

async function findPickerOr404(rawId) {
  const picker = await Picker.findByNumericId(parseId(rawId));
  if (!picker) throw notFound("Picker not found");
  return picker;
}

// GET /api/pickers?darkStoreId=1
export async function listPickers(req, res, next) {
  try {
    const { darkStoreId } = req.query;
    const pickers = await Picker.find()
      .byStore(darkStoreId ? Number(darkStoreId) : undefined)
      .sort({ id: 1 });
    res.status(200).json(pickers);
  } catch (err) {
    next(err);
  }
}

// GET /api/pickers/:id
export async function getPicker(req, res, next) {
  try {
    res.status(200).json(await findPickerOr404(req.params.id));
  } catch (err) {
    next(err);
  }
}

// POST /api/pickers
export async function createPicker(req, res, next) {
  try {
    const picker = await Picker.create(validatePicker(req.body, db.darkStores));
    res.status(201).json(picker);
  } catch (err) {
    next(err);
  }
}

// PUT /api/pickers/:id (partial update)
export async function updatePicker(req, res, next) {
  try {
    const picker = await findPickerOr404(req.params.id);
    picker.set(validatePicker(req.body, db.darkStores, { partial: true }));
    await picker.save();
    res.status(200).json(picker);
  } catch (err) {
    next(err);
  }
}

// DELETE /api/pickers/:id
export async function deletePicker(req, res, next) {
  try {
    const picker = await findPickerOr404(req.params.id);
    await picker.deleteOne();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}