import { describe, it, expect } from "vitest";
import {
  sanitizeScanSession,
  hasScanSession,
  cookiesToHeader,
  toPublicSession,
  buildToolOptions,
  sessionHeaders,
} from "../../utils/scan-session.js";

describe("scan-session", () => {
  it("returns null for empty input", () => {
    expect(sanitizeScanSession(null)).toBeNull();
    expect(sanitizeScanSession({})).toBeNull();
  });

  it("accepts Playwright storageState cookies and localStorage", () => {
    const session = sanitizeScanSession(
      {
        cookies: [
          {
            name: "sid",
            value: "abc",
            domain: "example.com",
            path: "/",
            httpOnly: true,
            sameSite: "Lax",
          },
        ],
        origins: [
          {
            origin: "https://example.com",
            localStorage: [{ name: "token", value: "t1" }],
          },
        ],
      },
      "https://example.com/app",
    );

    expect(session.cookies[0]).toMatchObject({
      name: "sid",
      value: "abc",
      domain: "example.com",
      path: "/",
    });
    expect(session.cookies[0].url).toBeUndefined();
    expect(session.origins[0].localStorage).toEqual([
      { name: "token", value: "t1" },
    ]);
  });

  it("fills cookie url from the page when domain is missing", () => {
    const session = sanitizeScanSession(
      { cookies: [{ name: "sid", value: "abc" }] },
      "https://example.com/app",
    );
    expect(session.cookies[0].url).toBe("https://example.com/app");
  });

  it("drops cookies with CR/LF and unknown headers", () => {
    const session = sanitizeScanSession({
      cookies: [{ name: "bad\ninject", value: "x" }],
      headers: { "X-OK": "1", "Bad Name": "nope", Authorization: "secret" },
    });
    expect(session.cookies).toBeUndefined();
    expect(session.headers).toEqual({
      "X-OK": "1",
      Authorization: "secret",
    });
  });

  it("does not expose cookie values in the public DTO", () => {
    const session = sanitizeScanSession({
      cookies: [{ name: "sid", value: "super-secret", url: "https://ex.com" }],
    });
    expect(toPublicSession(session)).toEqual({
      configured: true,
      cookieCount: 1,
      headerCount: 0,
      originCount: 0,
    });
    expect(JSON.stringify(toPublicSession(session))).not.toContain(
      "super-secret",
    );
  });

  it("builds Cookie headers and tool options only when a session exists", () => {
    const session = {
      cookies: [{ name: "sid", value: "abc" }],
      headers: { "X-Test": "1" },
    };
    expect(hasScanSession(session)).toBe(true);
    expect(cookiesToHeader(session.cookies)).toBe("sid=abc");
    expect(sessionHeaders(session)).toEqual({
      "X-Test": "1",
      Cookie: "sid=abc",
    });
    expect(
      buildToolOptions(session, { axeOptions: { tags: ["wcag22aa"] } }),
    ).toEqual({
      axeOptions: { tags: ["wcag22aa"] },
      session,
    });
    expect(buildToolOptions(null)).toBeNull();
  });
});
