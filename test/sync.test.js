import { describe, expect, it } from "vitest";
import { api } from "./helpers.js";
import { signToken } from "../src/services/authService.js";

const adminToken = signToken({ id: 1, email: "contact@josephrayar.me", role: "admin" });
const customerToken = signToken({ id: 2, email: "customer@example.com", role: "customer" });

describe("GitHub Sync API", () => {
  it("requires admin authentication", async () => {
    expect((await api().get("/api/sync/status")).status).toBe(401);
    expect((await api().post("/api/sync/github")).status).toBe(401);
    expect(
      (await api().get("/api/sync/status").set("Authorization", `Bearer ${customerToken}`)).status
    ).toBe(403);
  });

  it("returns sync status and skips gracefully when GITHUB_TOKEN is unset", async () => {
    const statusRes = await api()
      .get("/api/sync/status")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body).toMatchObject({
      configured: false,
      repo: "sumeth02/smart-quickcommerce",
      branch: "main",
      path: "src/data/live-snapshot.json"
    });

    const syncRes = await api()
      .post("/api/sync/github")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "integration-check" });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body).toMatchObject({
      synced: false,
      skipped: true,
      reason: "GITHUB_TOKEN not configured"
    });
  });
});
