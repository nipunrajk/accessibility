import logger from "../utils/logger.js";
import { UnauthorizedError, ServiceUnavailableError } from "./errorHandler.js";

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey =
    process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";

  return { url, anonKey, configured: Boolean(url && anonKey) };
}

/**
 * Validates a Supabase JWT by calling the Auth user endpoint.
 * @param {string} token
 * @returns {Promise<{ configured: boolean, user: object | null }>}
 */
export async function verifySupabaseToken(token) {
  const { url, anonKey, configured } = getSupabaseConfig();

  if (!configured) {
    return { configured: false, user: null };
  }

  const response = await fetch(`${url}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: anonKey,
    },
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    return { configured: true, user: null };
  }

  const user = await response.json();
  return { configured: true, user };
}

function extractBearerToken(req) {
  const header = req.headers.authorization || req.headers.Authorization || "";
  const [scheme, token] = String(header).split(" ");
  if (scheme !== "Bearer" || !token) {
    return null;
  }
  return token;
}

/**
 * Requires a valid Supabase session on every API request except public routes.
 * Skipped only in the test environment when Supabase is not configured.
 */
export async function requireAuth(req, res, next) {
  try {
    if (req.method === "OPTIONS") {
      return next();
    }

    const { configured } = getSupabaseConfig();

    if (!configured) {
      if (process.env.NODE_ENV === "test") {
        return next();
      }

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
