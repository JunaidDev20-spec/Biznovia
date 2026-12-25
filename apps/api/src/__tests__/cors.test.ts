import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createCorsMiddleware, validateFrontendOrigin } from "../lib/cors.js";

function createCorsApp(nodeEnv: string, frontendOrigin?: string) {
  const app = express();
  app.use(createCorsMiddleware({ nodeEnv, frontendOrigin }));
  app.get("/health", (_req, res) => res.status(200).json({ success: true }));
  return app;
}

describe("CORS configuration", () => {
  it("allows the configured frontend origin", async () => {
    const app = createCorsApp("production", "https://biznovia.example");
    const res = await request(app).get("/health").set("Origin", "https://biznovia.example");

    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("https://biznovia.example");
  });

  it("rejects an untrusted origin", async () => {
    const app = createCorsApp("production", "https://biznovia.example");
    const res = await request(app).get("/health").set("Origin", "https://untrusted.example");

    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("allows local development origins outside production", async () => {
    const app = createCorsApp("test", "https://biznovia.example");

    for (const origin of ["http://localhost:5173", "http://127.0.0.1:5173"]) {
      const res = await request(app).get("/health").set("Origin", origin);
      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-origin"]).toBe(origin);
    }
  });

  it("allows requests without an Origin header", async () => {
    const app = createCorsApp("production", "https://biznovia.example");
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
  });

  it("fails startup configuration when production FRONTEND_ORIGIN is missing", () => {
    expect(() => validateFrontendOrigin(undefined, "production"))
      .toThrow("FRONTEND_ORIGIN is required in production.");
  });

  it("rejects invalid FRONTEND_ORIGIN values", () => {
    expect(() => validateFrontendOrigin("https://biznovia.example/path", "production"))
      .toThrow("FRONTEND_ORIGIN must be a valid HTTP(S) origin without a path.");
  });
});
