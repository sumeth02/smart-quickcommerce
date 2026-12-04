// Live GCP -> GitHub snapshot sync service.
// Commits a JSON snapshot (src/data/live-snapshot.json) to GitHub via the Contents API
// whenever live data changes, using `[skip ci]` so CI/deploy does not enter a loop.

import { db, feeConfig } from "../data/db.js";
import Product from "../models/product.model.js";
import Inventory from "../models/inventory.model.js";

const DEFAULT_REPO = "sumeth02/smart-quickcommerce";
const DEFAULT_BRANCH = "main";
const DEFAULT_PATH = "src/data/live-snapshot.json";
const DEFAULT_DEBOUNCE_MS = 3000;

let debounceTimer = null;
let queuedReason = null;
let inFlight = null;
let needsFollowUp = false;

const state = {
  lastAttemptAt: null,
  lastSyncedAt: null,
  lastReason: null,
  lastCommitSha: null,
  lastError: null
};

function isVitest() {
  return (
    process.env.NODE_ENV === "test" ||
    process.env.VITEST === "true" ||
    Boolean(process.env.VITEST_WORKER_ID)
  );
}

function getConfig() {
  return {
    token: process.env.GITHUB_TOKEN?.trim() || "",
    repo: process.env.GITHUB_REPO?.trim() || DEFAULT_REPO,
    branch: process.env.GITHUB_BRANCH?.trim() || DEFAULT_BRANCH,
    path: process.env.GITHUB_SYNC_PATH?.trim() || DEFAULT_PATH,
    debounceMs: Number(process.env.GITHUB_SYNC_DEBOUNCE_MS) || DEFAULT_DEBOUNCE_MS
  };
}

function stripMongoFields(doc) {
  const clean = { ...doc };
  delete clean._id;
  delete clean.__v;
  return clean;
}

export async function buildLiveSnapshot() {
  const [products, inventory] = await Promise.all([
    Product.find().sort({ id: 1 }).lean(),
    Inventory.find().sort({ id: 1 }).lean()
  ]);

  return {
    darkStores: db.darkStores,
    products: products.map(stripMongoFields),
    inventory: inventory.map(stripMongoFields),
    feeConfig: { ...feeConfig },
    feeRules: db.feeRules,
    inventoryAlerts: db.inventoryAlerts,
    replenishments: db.replenishments
  };
}

function githubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "smart-quickcommerce-sync"
  };
}

async function fetchExistingFile(apiUrl, branch, token, fetchImpl) {
  const res = await fetchImpl(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
    method: "GET",
    headers: githubHeaders(token)
  });

  if (res.status === 404) return { sha: null, data: null };
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub GET failed (${res.status}): ${text}`);
  }

  const json = await res.json();
  let parsed = null;
  if (json.content) {
    try {
      const decoded = Buffer.from(json.content.replace(/\n/g, ""), "base64").toString("utf8");
      parsed = JSON.parse(decoded);
    } catch {
      parsed = null;
    }
  }
  return { sha: json.sha ?? null, data: parsed };
}

function normalizeForDiff(snapshot) {
  const comparable = { ...(snapshot ?? {}) };
  delete comparable.updatedAt;
  delete comparable.source;
  return JSON.stringify(comparable);
}

async function performSync(reason, fetchImpl = fetch) {
  const cfg = getConfig();
  if (!cfg.token) {
    return { synced: false, skipped: true, reason: "GITHUB_TOKEN not configured" };
  }

  const apiUrl = `https://api.github.com/repos/${cfg.repo}/contents/${cfg.path}`;
  state.lastAttemptAt = new Date().toISOString();
  state.lastReason = reason;

  try {
    const coreSnapshot = await buildLiveSnapshot();
    const existing = await fetchExistingFile(apiUrl, cfg.branch, cfg.token, fetchImpl);

    if (existing.data && normalizeForDiff(existing.data) === normalizeForDiff(coreSnapshot)) {
      state.lastError = null;
      return { synced: false, skipped: true, reason: "No snapshot changes detected" };
    }

    const payload = {
      updatedAt: new Date().toISOString(),
      source: "gcp-live",
      ...coreSnapshot
    };
    const encoded = Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, "utf8").toString("base64");

    const commitFile = async (sha) =>
      fetchImpl(apiUrl, {
        method: "PUT",
        headers: githubHeaders(cfg.token),
        body: JSON.stringify({
          message: `chore(data): sync ${reason} from live site [skip ci]`,
          content: encoded,
          branch: cfg.branch,
          ...(sha ? { sha } : {})
        })
      });

    let putRes = await commitFile(existing.sha);
    if (putRes.status === 409) {
      const latest = await fetchExistingFile(apiUrl, cfg.branch, cfg.token, fetchImpl);
      putRes = await commitFile(latest.sha);
    }

    if (!putRes.ok) {
      const text = await putRes.text();
      throw new Error(`GitHub PUT failed (${putRes.status}): ${text}`);
    }

    const result = await putRes.json();
    state.lastSyncedAt = payload.updatedAt;
    state.lastCommitSha = result.commit?.sha ?? null;
    state.lastError = null;
    return {
      synced: true,
      commitSha: state.lastCommitSha,
      branch: cfg.branch,
      path: cfg.path
    };
  } catch (err) {
    state.lastError = err.message;
    console.error("[githubSync] failed:", err.message);
    return { synced: false, error: err.message };
  }
}

export async function syncSnapshotToGitHub(reason = "manual-sync", { fetchImpl = fetch } = {}) {
  if (inFlight) {
    needsFollowUp = true;
    queuedReason = reason;
    return inFlight;
  }

  inFlight = performSync(reason, fetchImpl).finally(() => {
    inFlight = null;
    if (needsFollowUp) {
      const nextReason = queuedReason || "follow-up-sync";
      needsFollowUp = false;
      queuedReason = null;
      scheduleGitHubSync(nextReason);
    }
  });

  return inFlight;
}

export function scheduleGitHubSync(reason = "site-update") {
  if (isVitest()) return { scheduled: false, reason: "Skipped during tests" };
  const cfg = getConfig();
  if (!cfg.token) return { scheduled: false, reason: "GITHUB_TOKEN not configured" };

  queuedReason = reason;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    const activeReason = queuedReason || reason;
    queuedReason = null;
    void syncSnapshotToGitHub(activeReason);
  }, cfg.debounceMs);
  debounceTimer.unref?.();

  return { scheduled: true, reason };
}

export function getGitHubSyncStatus() {
  const cfg = getConfig();
  return {
    configured: Boolean(cfg.token),
    repo: cfg.repo,
    branch: cfg.branch,
    path: cfg.path,
    ...state
  };
}
