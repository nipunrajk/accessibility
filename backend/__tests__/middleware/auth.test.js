import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { requireAuth } from "../../middleware/auth.js";
import {
  UnauthorizedError,
  ServiceUnavailableError,
  RateLimitError,
} from "../../middleware/errorHandler.js";

vi.mock("../../utils/logger.js", () => ({
  default: {
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("requireAuth middleware", () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    req = {
      headers: {},
      path: "/api/schedules",
      method: "GET",
    };
    res = {};
    next = vi.fn();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("allows CORS preflight requests through", async () => {
    req.method = "OPTIONS";

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeUndefined();
  });

  it("skips verification in the test environment when Supabase is not configured", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_ANON_KEY", "");

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeUndefined();
  });

  it("attaches the guest user when auth is not enforced and Supabase is not configured", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_REQUIRED", "");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_ANON_KEY", "");

    await requireAuth(req, res, next);

    expect(req.user).toEqual({
      id: "guest-user",
      email: "guest@localhost",
      isGuest: true,
    });
    expect(next).toHaveBeenCalledWith();
  });

  it("treats placeholder Supabase credentials as unconfigured", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_REQUIRED", "");
    vi.stubEnv("SUPABASE_URL", "https://your-project.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "your-supabase-anon-or-publishable-key");

    await requireAuth(req, res, next);

    expect(req.user.id).toBe("guest-user");
  });

  it("falls back to the guest for a missing or rejected token when auth is not enforced", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_REQUIRED", "");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");

    await requireAuth(req, res, next);
    expect(req.user.id).toBe("guest-user");

    req.user = undefined;
    req.headers.authorization = "Bearer bad-token";
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }),
    );
    await requireAuth(req, res, next);
    expect(req.user.id).toBe("guest-user");
  });

  it("requires production to enforce auth unless AUTH_REQUIRED=false", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_REQUIRED", "");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_ANON_KEY", "");

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ServiceUnavailableError);
  });

  it("rejects requests when Supabase is not configured and AUTH_REQUIRED=true", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_REQUIRED", "true");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_ANON_KEY", "");

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ServiceUnavailableError);
  });

  it("rejects requests without a Bearer token", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_REQUIRED", "true");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it("rejects invalid tokens", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_REQUIRED", "true");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
    req.headers.authorization = "Bearer bad-token";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ message: "invalid" }),
      }),
    );

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it("returns 503 when Supabase is unavailable", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
    req.headers.authorization = "Bearer good-token";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ message: "unavailable" }),
      }),
    );

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ServiceUnavailableError);
  });

  it("returns 429 when Supabase rate-limits verification", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
    req.headers.authorization = "Bearer good-token";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ message: "too many requests" }),
      }),
    );

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(RateLimitError);
  });

  it("returns 503 when the Supabase request times out or fails", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
    req.headers.authorization = "Bearer good-token";

    const timeoutError = new Error("The operation was aborted due to timeout");
    timeoutError.name = "TimeoutError";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeoutError));

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ServiceUnavailableError);
  });

  it("attaches the user and continues on a valid token", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
    req.headers.authorization = "Bearer good-token";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ id: "user-1", email: "dev@example.com" }),
      }),
    );

    await requireAuth(req, res, next);

    expect(req.user).toEqual({ id: "user-1", email: "dev@example.com" });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeUndefined();
  });

  it("allows schedule ticks that present the shared secret", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("SCHEDULE_TICK_SECRET", "tick-secret");
    req.method = "POST";
    req.path = "/api/schedules/tick";
    req.headers["x-schedule-secret"] = "tick-secret";

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeUndefined();
  });

  it("allows unauthenticated access to core analyzer endpoints even when auth is enforced", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_REQUIRED", "true");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");

    const publicRoutes = [
      { method: "POST", path: "/analyze" },
      { method: "POST", path: "/analyze/" },
      { method: "POST", path: "/api/scan-elements" },
      { method: "POST", path: "/api/screenshot/capture" },
    ];

    for (const route of publicRoutes) {
      req = { headers: {}, ...route };
      next = vi.fn();
      await requireAuth(req, res, next);
      expect(next).toHaveBeenCalledWith();
      expect(req.user).toEqual({
        id: "guest-user",
        email: "guest@localhost",
        isGuest: true,
      });
    }
  });

  it("keeps non-analyzer, destructive screenshot, AI, GitHub, and schedule routes protected", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_REQUIRED", "true");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");

    const protectedRoutes = [
      { method: "GET", path: "/api/schedules" },
      { method: "POST", path: "/api/schedules?redirect=/analyze" },
      { method: "GET", path: "/api/github/config" },
      { method: "POST", path: "/api/github/connect" },
      { method: "POST", path: "/api/repo/modify" },
      { method: "POST", path: "/api/ai-analysis" },
      { method: "POST", path: "/api/ai-fixes" },
      { method: "GET", path: "/api/screenshot/list" },
      { method: "DELETE", path: "/api/screenshot/foo.png" },
      { method: "POST", path: "/api/screenshot/clean" },
      { method: "GET", path: "/analyze" },
    ];

    for (const route of protectedRoutes) {
      req = { headers: {}, ...route };
      next = vi.fn();
      await requireAuth(req, res, next);
      expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    }
  });

  it("attaches the real user on public analyzer routes when a valid token is sent", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_REQUIRED", "true");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
    req = {
      method: "POST",
      path: "/analyze",
      headers: { authorization: "Bearer good-token" },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ id: "user-42", email: "signedin@example.com" }),
      }),
    );

    await requireAuth(req, res, next);

    expect(req.user).toEqual({
      id: "user-42",
      email: "signedin@example.com",
    });
    expect(next).toHaveBeenCalledWith();
  });
});
