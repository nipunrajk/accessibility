import { Octokit } from "@octokit/rest";
import logger from "../utils/logger.js";
import {
  setUserGitHubConfig,
  getUserGitHubConfig,
  toPublicGitHubConfig,
} from "../services/github-config.store.js";

export const connectGitHub = async (req, res) => {
  try {
    const githubToken = req.body.githubToken || req.body.code;
    const { owner, repo } = req.body;

    if (!githubToken) {
      return res.status(400).json({
        success: false,
        message: "GitHub token is required",
      });
    }

    const octokit = new Octokit({
      auth: githubToken,
    });

    try {
      const { data: user } = await octokit.users.getAuthenticated();

      if (owner && repo) {
        try {
          await octokit.repos.get({ owner, repo });
        } catch {
          return res.status(400).json({
            success: false,
            message: `Repository ${owner}/${repo} not found or not accessible with this token`,
          });
        }
      }

      const config = {
        githubToken,
        owner: owner || user.login,
        repo: repo || "",
      };

      if (req.user?.id) {
        setUserGitHubConfig(req.user.id, config);
      }

      let repositories = [];
      if (!repo) {
        try {
          const { data: repos } = await octokit.repos.listForAuthenticatedUser({
            sort: "updated",
            per_page: 10,
          });
          repositories = repos.map((r) => ({
            name: r.name,
            full_name: r.full_name,
            private: r.private,
            updated_at: r.updated_at,
          }));
        } catch (error) {
          logger.warn("Could not fetch repositories", error);
        }
      }

      res.json({
        success: true,
        message: "GitHub connection successful",
        data: {
          user: {
            login: user.login,
            name: user.name,
            avatar_url: user.avatar_url,
          },
          config: {
            owner: config.owner,
            repo: config.repo,
          },
        },
        repositories,
      });
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid GitHub token or insufficient permissions",
      });
    }
  } catch (error) {
    logger.error("GitHub connection error", error);
    res.status(500).json({
      success: false,
      message: "Failed to connect to GitHub: " + error.message,
    });
  }
};

export const getGitHubConfig = async (req, res) => {
  const stored = getUserGitHubConfig(req.user?.id);
  res.json({
    success: true,
    ...toPublicGitHubConfig(stored),
  });
};
