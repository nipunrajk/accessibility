import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { requireAuth } from "../../middleware/auth.js";
import {
  UnauthorizedError,
  ServiceUnavailableError,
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
      path: "/analyze",
      method: "POST",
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

  it("rejects requests when Supabase is not configured outside tests", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_ANON_KEY", "");

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ServiceUnavailableError);
  });

  it("rejects requests without a Bearer token", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it("rejects invalid tokens", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
    req.headers.authorization = "Bearer bad-token";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ message: "invalid" }),
      }),
    );

    await requireAuth(req, res, next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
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
});
