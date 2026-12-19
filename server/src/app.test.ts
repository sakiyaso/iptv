import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { openDatabase } from "./db.js";

const radio = {
  itemKey: "radio:test-1",
  kind: "radio",
  title: "Test FM",
  streamUrl: "https://example.com/stream.mp3",
  logoUrl: null,
};

describe("API", () => {
  let app: FastifyInstance;

  beforeEach(() => {
    app = buildApp(openDatabase(":memory:"));
  });

  afterEach(async () => {
    await app.close();
  });

  it("reports health", async () => {
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("toggles a favourite on and off", async () => {
    const on = await app.inject({ method: "POST", url: "/api/favourites/toggle", payload: radio });
    expect(on.json()).toEqual({ favourite: true });

    const listed = await app.inject({ method: "GET", url: "/api/favourites" });
    expect(listed.json().items).toHaveLength(1);

    const off = await app.inject({ method: "POST", url: "/api/favourites/toggle", payload: radio });
    expect(off.json()).toEqual({ favourite: false });

    const empty = await app.inject({ method: "GET", url: "/api/favourites" });
    expect(empty.json().items).toEqual([]);
  });

  it("records plays, lists them newest first and clears them", async () => {
    await app.inject({ method: "POST", url: "/api/history", payload: radio });
    await app.inject({
      method: "POST",
      url: "/api/history",
      payload: { ...radio, itemKey: "radio:test-2", title: "Second FM" },
    });

    const listed = await app.inject({ method: "GET", url: "/api/history" });
    const items = listed.json().items as { title: string }[];
    expect(items.map((item) => item.title)).toEqual(["Second FM", "Test FM"]);

    const cleared = await app.inject({ method: "DELETE", url: "/api/history" });
    expect(cleared.statusCode).toBe(204);

    const after = await app.inject({ method: "GET", url: "/api/history" });
    expect(after.json().items).toEqual([]);
  });

  it("rejects stream URLs that are not http or https", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/favourites/toggle",
      payload: { ...radio, streamUrl: "file:///etc/passwd" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects unknown fields in the body", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/favourites/toggle",
      payload: { ...radio, extra: true },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects an invalid kind", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/history",
      payload: { ...radio, kind: "podcast" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects bodies over the size limit", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/history",
      payload: { ...radio, title: "x".repeat(2 * 1024 * 1024) },
    });
    expect(res.statusCode).toBe(413);
  });
});
