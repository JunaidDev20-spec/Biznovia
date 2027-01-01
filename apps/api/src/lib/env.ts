import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import dotenv from "dotenv";

// Load .env anchored to this file's directory so the path is correct
// regardless of process.cwd().  prisma.ts lives at src/lib/ — two levels
// up reaches apps/api/ where .env resides.
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: resolve(__dirname, "../../.env") });

function required(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(
      `Missing required environment variable: ${key}. ` +
        `Check apps/api/.env (see .env.example for the template).`
    );
  }
  return val;
}

export const env = {
  DATABASE_URL: required("DATABASE_URL"),
  JWT_SECRET: required("JWT_SECRET"),
  JWT_EXPIRES_IN: process.env["JWT_EXPIRES_IN"] ?? "24h",
  PORT: parseInt(process.env["PORT"] ?? "5000", 10),
  NODE_ENV: process.env["NODE_ENV"] ?? "development",
  FRONTEND_ORIGIN: process.env["FRONTEND_ORIGIN"]?.trim(),
  SMTP_HOST: process.env["SMTP_HOST"]?.trim(),
  SMTP_PORT: parseInt(process.env["SMTP_PORT"] ?? "587", 10),
  SMTP_SECURE: process.env["SMTP_SECURE"] === "true",
  SMTP_USER: process.env["SMTP_USER"]?.trim(),
  SMTP_PASS: process.env["SMTP_PASS"],
  SMTP_FROM: process.env["SMTP_FROM"]?.trim(),
  SMTP_CREDENTIAL_ENCRYPTION_KEY: process.env["SMTP_CREDENTIAL_ENCRYPTION_KEY"]?.trim(),
  // When "true" AND the server is not running in production, the
  // /api/auth/demo-credentials endpoint is enabled so the login page
  // can offer the Testing section with demo-account autofill.
  DEMO_LOGIN_PANEL: process.env["DEMO_LOGIN_PANEL"] === "true" && process.env["NODE_ENV"] !== "production",
} as const;

export function validateProductionFrontendOrigin(rawOrigin: string | undefined): string {
  const value = rawOrigin?.trim();
  if (!value) {
    throw new Error("FRONTEND_ORIGIN is required in production.");
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("FRONTEND_ORIGIN must be a valid HTTPS production URL.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:") {
    throw new Error("FRONTEND_ORIGIN must use HTTPS in production.");
  }
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost")
  ) {
    throw new Error("FRONTEND_ORIGIN cannot point to localhost in production.");
  }
  return value.replace(/\/$/, "");
}

if (env.NODE_ENV === "production") {
  validateProductionFrontendOrigin(env.FRONTEND_ORIGIN);
}

if (env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters long.");
}
