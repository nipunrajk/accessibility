import { describe, it, expect, beforeEach } from "vitest";
import {
  setUserGitHubConfig,
  getUserGitHubConfig,
  clearUserGitHubConfig,
  resolveGitHubConfig,
  toPublicGitHubConfig,
  _resetGitHubConfigStore,
} from "../../services/github-config.store.js";

describe("github-config.store", () => {
  beforeEach(() => {
    _resetGitHubConfigStore();
  });

  it("stores and returns config per user", () => {
    setUserGitHubConfig("user-a", {
      githubToken: "ghp_aaaa",
      owner: "alice",
      repo: "site",
    });
    setUserGitHubConfig("user-b", {
      githubToken: "ghp_bbbb",
      owner: "bob",
      repo: "app",
    });

    expect(getUserGitHubConfig("user-a").githubToken).toBe("ghp_aaaa");
    expect(getUserGitHubConfig("user-b").owner).toBe("bob");
  });

  it("does not leak one user's token to another", () => {
    setUserGitHubConfig("user-a", {
      githubToken: "secret-a",
      owner: "alice",
      repo: "site",
    });

    expect(getUserGitHubConfig("user-b")).toBeNull();
    expect(() =>
      resolveGitHubConfig({ user: { id: "user-b" }, body: {} }),
    ).toThrow(/not connected/i);
  });

  it("prefers request-body credentials over stored ones", () => {
    setUserGitHubConfig("user-a", {
      githubToken: "stored",
      owner: "stored-owner",
      repo: "stored-repo",
    });

    const resolved = resolveGitHubConfig({
      user: { id: "user-a" },
      body: {
        githubToken: "body-token",
        owner: "body-owner",
        repo: "body-repo",
      },
    });

    expect(resolved).toEqual({
      githubToken: "body-token",
      owner: "body-owner",
      repo: "body-repo",
    });
  });

  it("accepts legacy `code` as the token field", () => {
    const resolved = resolveGitHubConfig({
      user: { id: "user-a" },
      body: { code: "ghp_legacy", owner: "alice", repo: "site" },
    });

    expect(resolved.githubToken).toBe("ghp_legacy");
  });

  it("omits the token from the public config view", () => {
    expect(
      toPublicGitHubConfig({
        githubToken: "secret",
        owner: "alice",
        repo: "site",
      }),
    ).toEqual({ configured: true, owner: "alice", repo: "site" });
  });

  it("clears a user's stored credentials", () => {
    setUserGitHubConfig("user-a", {
      githubToken: "secret",
      owner: "alice",
      repo: "site",
    });
    clearUserGitHubConfig("user-a");
    expect(getUserGitHubConfig("user-a")).toBeNull();
  });
});
