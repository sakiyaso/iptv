import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { openDatabase } from "../db.js";

describe("GET /api/test-stream/silence.wav", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("serves a valid WAV header", async () => {
    app = buildApp(openDatabase(":memory:"));

    const res = await app.inject({ method: "GET", url: "/api/test-stream/silence.wav" });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("audio/wav");
    expect(res.rawPayload.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(res.rawPayload.subarray(8, 12).toString("ascii")).toBe("WAVE");
  });
});
