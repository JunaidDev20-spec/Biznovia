import cors, { type CorsOptions } from "cors";

export interface CorsConfig {
  nodeEnv: string;
  frontendOrigin?: string;
}

export function validateFrontendOrigin(value: string | undefined, nodeEnv: string): string | undefined {
  if (!value) {
    if (nodeEnv === "production") {
      throw new Error("FRONTEND_ORIGIN is required in production.");
    }
    return undefined;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("FRONTEND_ORIGIN must be a valid HTTP(S) origin.");
  }

  if ((url.protocol !== "http:" && url.protocol !== "https:")
    || url.username
    || url.password
    || url.pathname !== "/"
    || url.search
    || url.hash) {
    throw new Error("FRONTEND_ORIGIN must be a valid HTTP(S) origin without a path.");
  }

  return `${url.protocol}//${url.host}`;
}

export function createCorsOptions(config: CorsConfig): CorsOptions {
  const frontendOrigin = validateFrontendOrigin(config.frontendOrigin, config.nodeEnv);
  const allowedOrigins = new Set<string>();
  if (frontendOrigin) allowedOrigins.add(frontendOrigin);

  if (config.nodeEnv !== "production") {
    allowedOrigins.add("http://localhost:5173");
    allowedOrigins.add("http://127.0.0.1:5173");
  }

  return {
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  };
}

export function createCorsMiddleware(config: CorsConfig) {
  return cors(createCorsOptions(config));
}
