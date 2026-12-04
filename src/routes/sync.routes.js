import express from "express";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getGitHubSyncStatus, syncSnapshotToGitHub } from "../services/githubSyncService.js";

const router = express.Router();

router.get("/status", requireAuth, requireAdmin, (_req, res) => {
  res.json(getGitHubSyncStatus());
});

router.post("/github", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const reason = typeof req.body?.reason === "string" && req.body.reason.trim()
    ? req.body.reason.trim()
    : "admin-manual-sync";
  const result = await syncSnapshotToGitHub(reason);
  res.json({ ...result, status: getGitHubSyncStatus() });
}));

export default router;
