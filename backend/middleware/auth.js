import logger from "../utils/logger.js";
import {
  UnauthorizedError,
  ServiceUnavailableError,
  RateLimitError,
} from "./errorHandler.js";

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey =
    process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";

  const configured = Boolean(url && anonKey && !url.includes("your-project"));
  const authRequired =
    process.env.AUTH_REQUIRED === "true" ||
    (process.env.NODE_ENV === "production" &&
      process.env.AUTH_REQUIRED !== "false");

  return { url, anonKey, configured, authRequired };
}

/**
 * Validates a Supabase JWT by calling the Auth user endpoint.
 * Distinguishes invalid/expired tokens from Auth service failures so
 * callers do not report outages as 401s.
 * @param {string} token
 * @returns {Promise<{ configured: boolean, user: object | null }>}
 */
export async function verifySupabaseToken(token) {
  const { url, anonKey, configured } = getSupabaseConfig();

  if (!configured) {
    return { configured: false, user: null };
  }

  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
      },
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      const user = await response.json();
      return { configured: true, user };
    }

    if (response.status === 429) {
      throw new RateLimitError(
        "Authentication service is rate-limited. Please try again shortly.",
      );
    }

    // 4xx (except 429) means the token itself was rejected.
    if (response.status >= 400 && response.status < 500) {
      return { configured: true, user: null };
    }

    throw new ServiceUnavailableError(
      "Authentication service is temporarily unavailable",
    );
  } catch (error) {
    if (
      error instanceof ServiceUnavailableError ||
      error instanceof RateLimitError
    ) {
      throw error;
    }

    logger.warn("Supabase auth verification failed", {
      name: error.name,
      message: error.message,
      code: error.code,
    });
    throw new ServiceUnavailableError(
      "Authentication service is temporarily unavailable",
    );
  }
}

function extractBearerToken(req) {
  const header = req.headers.authorization || req.headers.Authorization || "";
  const [scheme, token] = String(header).split(" ");
  if (scheme !== "Bearer" || !token) {
    return null;
  }
  return token;
}

function headerValue(req, name) {
  if (typeof req.get === "function") return req.get(name);
  const headers = req.headers || {};
  return headers[name] || headers[name.toLowerCase()];
}

function isAuthorizedScheduleTick(req) {
  const secret = process.env.SCHEDULE_TICK_SECRET;
  if (!secret || req.method !== "POST") return false;
  const path = `${req.path || ""} ${req.originalUrl || ""}`;
  if (!path.includes("/api/schedules/tick")) return false;
  const provided =
    headerValue(req, "x-schedule-secret") ||
    req.body?.secret ||
    req.query?.secret;
  return provided === secret;
}

const PUBLIC_ANALYZER_ROUTES = new Set([
  "POST /analyze",
  "POST /api/scan-elements",
  "POST /api/screenshot/capture",
]);

function isPublicAnalyzerRoute(req) {
  const rawPath = (req.path || req.originalUrl || "").split("?")[0];
  const normalizedPath = rawPath.replace(/\/+$/, "") || "/";
  return PUBLIC_ANALYZER_ROUTES.has(
    `${String(req.method || "").toUpperCase()} ${normalizedPath}`,
  );
}

/**
 * Requires a valid Supabase session on every API request except public routes
 * when auth is enforced (production or AUTH_REQUIRED=true). Core analyzer
 * routes stay reachable for visitors without a session (protected by SSRF
 * checks via url-guard); account, AI, GitHub, and schedule routes remain
 * strictly protected.
 */
export async function requireAuth(req, res, next) {
  try {
    if (req.method === "OPTIONS") {
      return next();
    }

    if (isAuthorizedScheduleTick(req)) {
      return next();
    }

    const { configured, authRequired } = getSupabaseConfig();
    const allowGuest = !authRequired || isPublicAnalyzerRoute(req);

    if (allowGuest) {
      // Guest / public analyzer mode: a valid Supabase session is honoured
      // when present (so per-user data stays separate), otherwise fall back
      // to the guest user.
      const guestToken = configured ? extractBearerToken(req) : null;
      if (guestToken) {
        // Auth outages/rate limits throw here on purpose: a signed-in user
        // must not silently become the shared guest.
        const { user } = await verifySupabaseToken(guestToken);
        if (user?.id) {
          req.user = { id: user.id, email: user.email || "" };
          return next();
        }
      }
      req.user = { id: "guest-user", email: "guest@localhost", isGuest: true };
      return next();
    }

    if (!configured) {
      throw new ServiceUnavailableError(
        "Authentication is not configured on the server. Set SUPABASE_URL and SUPABASE_ANON_KEY.",
      );
    }

    const token = extractBearerToken(req);
    if (!token) {
      throw new UnauthorizedError("Missing or invalid Authorization header");
    }

    const { user } = await verifySupabaseToken(token);
    if (!user?.id) {
      throw new UnauthorizedError("Invalid or expired session");
    }

    req.user = {
      id: user.id,
      email: user.email || "",
    };

    return next();
  } catch (error) {
    logger.warn("Auth middleware rejected request", {
      path: req.path,
      method: req.method,
      code: error.code,
    });
    return next(error);
  }
}

export default requireAuth;
