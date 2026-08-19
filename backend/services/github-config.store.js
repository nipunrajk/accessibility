/**
 * Per-user GitHub credentials stored in memory only.
 * Never write PATs to disk — a shared config.json would leak tokens
 * across accounts on a multi-user server.
 */

const configsByUserId = new Map();

/**
 * @param {string} userId
 * @param {{ githubToken: string, owner?: string, repo?: string }} config
 */
export function setUserGitHubConfig(userId, config) {
  if (!userId) {
    throw new Error(
      "Cannot store GitHub credentials without an authenticated user",
    );
  }

  configsByUserId.set(userId, {
    githubToken: config.githubToken,
    owner: config.owner || "",
    repo: config.repo || "",
    updatedAt: Date.now(),
  });
}

/**
 * @param {string | undefined} userId
 * @returns {{ githubToken: string, owner: string, repo: string, updatedAt: number } | null}
 */
export function getUserGitHubConfig(userId) {
  if (!userId) return null;
  return configsByUserId.get(userId) || null;
}

/**
 * @param {string | undefined} userId
 */
export function clearUserGitHubConfig(userId) {
  if (userId) {
    configsByUserId.delete(userId);
  }
}

/**
 * Resolve GitHub credentials for this request.
 * Prefers token/owner/repo on the request body, then the current user's store.
 *
 * @param {import('express').Request} req
 * @returns {{ githubToken: string, owner: string, repo: string }}
 */
export function resolveGitHubConfig(req) {
  const body = req.body || {};
  const stored = getUserGitHubConfig(req.user?.id);

  const githubToken = body.githubToken || body.code || stored?.githubToken;
  const owner = body.owner || stored?.owner;
  const repo = body.repo || stored?.repo;

  if (!githubToken) {
    const error = new Error(
      "GitHub is not connected for this account. Connect a repository first.",
    );
    error.statusCode = 400;
    throw error;
  }

  if (!owner || !repo) {
    const error = new Error("GitHub owner and repository are required.");
    error.statusCode = 400;
    throw error;
  }

  return { githubToken, owner, repo };
}

/**
 * Public view of a stored config (never includes the token).
 * @param {{ githubToken?: string, owner?: string, repo?: string } | null} config
 */
export function toPublicGitHubConfig(config) {
  if (!config?.githubToken) {
    return { configured: false, owner: "", repo: "" };
  }

  return {
    configured: true,
    owner: config.owner || "",
    repo: config.repo || "",
  };
}

/**
 * @param {import('@octokit/rest').Octokit} octokit
 * @param {string} owner
 * @param {string} repo
 * @returns {Promise<string>}
 */
export async function getRepoDefaultBranch(octokit, owner, repo) {
  const { data } = await octokit.repos.get({ owner, repo });
  return data.default_branch || "main";
}

/** @internal test helper */
export function _resetGitHubConfigStore() {
  configsByUserId.clear();
}
