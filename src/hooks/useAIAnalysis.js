/**
 * useAIAnalysis Hook
 * Handles AI analysis and fix generation operations via the backend API.
 */

import { useState, useEffect } from "react";
import aiAPI from "../services/api/ai.api";
import { handleError, createAIProviderError } from "../utils/errorHandler";
import logger from "../utils/logger";

export const useAIAnalysis = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [aiAvailable, setAiAvailable] = useState(true);

  useEffect(() => {
    let cancelled = false;
    aiAPI
      .checkAvailability()
      .then((available) => {
        if (!cancelled) setAiAvailable(available);
      })
      .catch(() => {
        if (!cancelled) setAiAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const runAIAnalysis = async (results) => {
    setLoading(true);
    setError(null);

    try {
      logger.info("Starting AI analysis");

      const analysis = await aiAPI.getAnalysis(results);

      if (analysis) {
        logger.success("AI analysis completed");
        setAiAvailable(true);
        return analysis;
      }

      logger.warn("AI analysis returned no results");
      return null;
    } catch (err) {
      const aiError = createAIProviderError("AI analysis failed", err);
      const errorInfo = handleError(aiError);
      setError(errorInfo.message);
      logger.warn("AI analysis unavailable, continuing without AI insights", {
        error: err.message,
      });
      return null;
    } finally {
      setLoading(false);
    }
  };

  const generateFixes = async (issues) => {
    if (!issues || issues.length === 0) {
      logger.info("No issues to generate fixes for");
      return null;
    }

    setLoading(true);
    setError(null);

    try {
      logger.info("Generating AI fix suggestions", {
        issueCount: issues.length,
      });

      const fixes = await aiAPI.getFixes(issues);

      if (fixes) {
        const fixCount = Object.keys(fixes).length;
        logger.success("AI fixes generated", { fixCount });
        setAiAvailable(true);
        return fixes;
      }

      logger.warn("AI fix generation returned no results");
      return null;
    } catch (err) {
      const aiError = createAIProviderError("AI fix generation failed", err);
      const errorInfo = handleError(aiError);
      setError(errorInfo.message);
      logger.warn("AI fixes unavailable, continuing without fix suggestions", {
        error: err.message,
      });
      return null;
    } finally {
      setLoading(false);
    }
  };

  const checkAvailability = async () => {
    try {
      const available = await aiAPI.checkAvailability();
      setAiAvailable(available);
      return available;
    } catch (err) {
      logger.debug("AI availability check failed", { error: err.message });
      setAiAvailable(false);
      return false;
    }
  };

  const clearError = () => {
    setError(null);
  };

  return {
    runAIAnalysis,
    generateFixes,
    checkAvailability,
    loading,
    error,
    aiAvailable,
    clearError,
  };
};
