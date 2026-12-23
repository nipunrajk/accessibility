import { describe, it, expect, vi } from "vitest";

vi.mock("node:dns/promises", () => ({
  default: {
    lookup: vi.fn(async (host) =>
      host === "rebind.example.com"
        ? [{ address: "127.0.0.1", family: 4 }]
        : [{ address: "93.184.216.34", family: 4 }],
    ),
  },
}));

import { assertPublicUrl, isPrivateAddress } from "../../utils/url-guard.js";

describe("isPrivateAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
  ])("flags %s", (ip) => expect(isPrivateAddress(ip)).toBe(true));

  it.each(["93.184.216.34", "8.8.8.8", "2606:4700::1111"])("allows %s", (ip) =>
    expect(isPrivateAddress(ip)).toBe(false),
  );
});

describe("assertPublicUrl", () => {
  it.each([
    "http://localhost:3000",
    "http://127.0.0.1/",
    "http://[::1]/",
    "http://169.254.169.254/latest/meta-data",
    "http://rebind.example.com/",
    "http://foo.local/",
  ])("blocks %s", async (url) => {
    await expect(assertPublicUrl(url)).rejects.toThrow(/public host|resolved/);
  });

  it("allows public hosts", async () => {
    await expect(assertPublicUrl("https://example.com/a")).resolves.toBe(
      "https://example.com/a",
    );
  });

  it("can be disabled for trusted local setups", async () => {
    process.env.ALLOW_PRIVATE_TARGETS = "true";
    await expect(
      assertPublicUrl("http://localhost:3000"),
    ).resolves.toBeTruthy();
    delete process.env.ALLOW_PRIVATE_TARGETS;
  });
});
