import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Product from "../../src/models/product.model.js";
import Inventory from "../../src/models/inventory.model.js";
import { resetDb } from "../../src/data/db.js";
import {
  buildLiveSnapshot,
  getGitHubSyncStatus,
  scheduleGitHubSync,
  syncSnapshotToGitHub
} from "../../src/services/githubSyncService.js";

describe("githubSyncService", () => {
  const sampleProducts = [{ _id: "m1", __v: 0, id: 1, name: "Bananas", category: "Produce", price: 1.99 }];
  const sampleInventory = [{ _id: "i1", __v: 0, id: 1, darkStoreId: 1, productId: 1, quantity: 20, lowStockThreshold: 5 }];

  beforeEach(() => {
    resetDb();
    delete process.env.GITHUB_TOKEN;
    delete process.env.GITHUB_REPO;
    delete process.env.GITHUB_BRANCH;

    vi.spyOn(Product, "find").mockReturnValue({
      sort: () => ({ lean: async () => sampleProducts })
    });
    vi.spyOn(Inventory, "find").mockReturnValue({
      sort: () => ({ lean: async () => sampleInventory })
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.GITHUB_TOKEN;
    delete process.env.GITHUB_REPO;
    delete process.env.GITHUB_BRANCH;
  });

  it("builds a clean snapshot stripping Mongo internal fields", async () => {
    const snap = await buildLiveSnapshot();
    expect(snap.products).toEqual([{ id: 1, name: "Bananas", category: "Produce", price: 1.99 }]);
    expect(snap.inventory).toEqual([{ id: 1, darkStoreId: 1, productId: 1, quantity: 20, lowStockThreshold: 5 }]);
    expect(snap.darkStores.length).toBeGreaterThan(0);
  });

  it("skips sync cleanly when GITHUB_TOKEN is not set", async () => {
    const res = await syncSnapshotToGitHub("unit-test");
    expect(res).toEqual({ synced: false, skipped: true, reason: "GITHUB_TOKEN not configured" });
    expect(scheduleGitHubSync("unit-test").scheduled).toBe(false);
    expect(getGitHubSyncStatus().configured).toBe(false);
  });

  it("creates src/data/live-snapshot.json on GitHub with [skip ci] when file does not exist", async () => {
    process.env.GITHUB_TOKEN = "ghp_test_token";
    process.env.GITHUB_REPO = "sumeth02/smart-quickcommerce";
    process.env.GITHUB_BRANCH = "main";

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ status: 404, ok: false })
      .mockResolvedValueOnce({
        status: 201,
        ok: true,
        json: async () => ({ commit: { sha: "abc123" } })
      });

    const res = await syncSnapshotToGitHub("inventory-update", { fetchImpl: fetchMock });
    expect(res).toMatchObject({ synced: true, commitSha: "abc123", branch: "main", path: "src/data/live-snapshot.json" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [putUrl, putOpts] = fetchMock.mock.calls[1];
    expect(putUrl).toBe("https://api.github.com/repos/sumeth02/smart-quickcommerce/contents/src/data/live-snapshot.json");
    expect(putOpts.method).toBe("PUT");
    const body = JSON.parse(putOpts.body);
    expect(body.message).toContain("[skip ci]");
    expect(body.branch).toBe("main");
    expect(body.sha).toBeUndefined();
  });

  it("skips commit if the remote snapshot already matches", async () => {
    process.env.GITHUB_TOKEN = "ghp_test_token";
    const snap = await buildLiveSnapshot();
    const existingPayload = { updatedAt: "2026-01-01T00:00:00.000Z", source: "gcp-live", ...snap };
    const fetchMock = vi.fn().mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({
        sha: "sha_same",
        content: Buffer.from(JSON.stringify(existingPayload)).toString("base64")
      })
    });

    const res = await syncSnapshotToGitHub("no-op", { fetchImpl: fetchMock });
    expect(res).toEqual({ synced: false, skipped: true, reason: "No snapshot changes detected" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once on 409 conflict with the refreshed SHA", async () => {
    process.env.GITHUB_TOKEN = "ghp_test_token";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ sha: "old_sha", content: Buffer.from("{}").toString("base64") })
      })
      .mockResolvedValueOnce({ status: 409, ok: false, text: async () => "conflict" })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ sha: "new_sha", content: Buffer.from("{}").toString("base64") })
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ commit: { sha: "retry_ok" } })
      });

    const res = await syncSnapshotToGitHub("product-update", { fetchImpl: fetchMock });
    expect(res.synced).toBe(true);
    expect(res.commitSha).toBe("retry_ok");
    const retryBody = JSON.parse(fetchMock.mock.calls[3][1].body);
    expect(retryBody.sha).toBe("new_sha");
  });
});
