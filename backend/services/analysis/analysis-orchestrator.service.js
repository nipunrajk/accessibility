import lighthouseService from "./lighthouse.service.js";
import axeService from "./axe.service.js";
import resultsMerger from "./results-merger.service.js";
import pa11yService from "../accessibility/pa11yService.js";
import keyboardService from "../accessibility/keyboardService.js";
import advancedAccessibilityService from "../accessibility/advanced-accessibility.service.js";
import { buildStandardsEvidence } from "../accessibility/standards-map.service.js";
import { aiAnalysisService } from "../ai/index.js";
import logger from "../../utils/logger.js";
import { createInternalError } from "../../utils/errorHandler.js";
import {
  buildToolOptions,
  hasScanSession,
  toPublicSession,
} from "../../utils/scan-session.js";

/**
 * Analysis Orchestrator Service
 * Coordinates Lighthouse, Axe-Core, and AI analysis
 * Handles parallel execution and progress tracking
 */
class AnalysisOrchestratorService {
  /**
   * Run complete website analysis
   * @param {Object} options - Analysis options
   * @param {string} options.url - URL to analyze
   * @param {boolean} options.includeAI - Include AI analysis
   * @param {boolean} options.includeAxe - Include Axe-Core analysis
   * @param {boolean} options.includePa11y - Include Pa11y analysis
   * @param {boolean} options.includeKeyboard - Include keyboard testing
   * @param {Function} options.onProgress - Progress callback
   * @returns {Promise<Object>} Complete analysis results
   */
  async analyzeWebsite(options) {
    const {
      url,
      includeAI = true,
      includeAxe = true,
      includePa11y = true,
      includeKeyboard = true,
      axeOptions = null,
      session = null,
      onProgress,
    } = options;

    logger.info("Starting website analysis orchestration", {
      url,
      includeAI,
      includeAxe,
      includePa11y,
      includeKeyboard,
      hasSession: Boolean(session),
    });

    try {
      // Send initial progress
      this._sendProgress(onProgress, {
        message: "Starting comprehensive website analysis...",
        progress: 0,
      });

      // Run all accessibility tools SEQUENTIALLY to prevent Out of Memory on Render's 512MB free tier.
      const startTime = Date.now();
      const toolErrors = {};

      let scanResults = null;
      try {
        scanResults = await this._runLighthouseAnalysis(
          url,
          onProgress,
          session,
        );
      } catch (e) {
        logger.error("Lighthouse failed", e);
        toolErrors.lighthouse = e.message;
        this._sendProgress(onProgress, {
          message: `Lighthouse analysis failed: ${e.message}`,
          progress: 5,
          warning: true,
        });
      }

      let axeResults = null;
      if (includeAxe) {
        this._sendProgress(onProgress, {
          message: "Running Axe-Core accessibility analysis...",
          progress: 10,
        });
        try {
          axeResults = await this._runAxeAnalysis(url, axeOptions, session);
        } catch (e) {
          logger.error("Axe failed", e);
          toolErrors.axe = e.message;
          this._sendProgress(onProgress, {
            message: `Axe-Core analysis failed: ${e.message}`,
            progress: 12,
            warning: true,
          });
        }
      }

      let pa11yResults = null;
      if (includePa11y) {
        this._sendProgress(onProgress, {
          message: "Running Pa11y multi-engine analysis...",
          progress: 15,
        });
        try {
          pa11yResults = await this._runPa11yAnalysis(url, session);
        } catch (e) {
          logger.error("Pa11y failed", e);
          toolErrors.pa11y = e.message;
          this._sendProgress(onProgress, {
            message: `Pa11y analysis failed: ${e.message}`,
            progress: 17,
            warning: true,
          });
        }
      }

      let keyboardResults = null;
      if (includeKeyboard) {
        this._sendProgress(onProgress, {
          message: "Running keyboard accessibility testing...",
          progress: 20,
        });
        try {
          keyboardResults = await this._runKeyboardAnalysis(url, session);
        } catch (e) {
          logger.error("Keyboard analysis failed", e);
          toolErrors.keyboard = e.message;
          this._sendProgress(onProgress, {
            message: `Keyboard analysis failed: ${e.message}`,
            progress: 22,
            warning: true,
          });
        }
      }

      let extraUrls = [];
      try {
        extraUrls = await this._discoverExtraPages(url, scanResults, session);
      } catch (e) {
        logger.warn("Multi-page crawl skipped", { error: e.message });
        toolErrors.crawl = e.message;
      }

      if (includeAxe && axeResults && extraUrls.length > 0) {
        try {
          this._sendProgress(onProgress, {
            message: `Scanning ${extraUrls.length} additional page(s) with axe-core...`,
            progress: 35,
          });
          const extraAxeOpts = buildToolOptions(
            session,
            axeOptions ? { axeOptions } : {},
          );
          const extraAxe = extraAxeOpts
            ? await axeService.analyzeMultiplePages(extraUrls, extraAxeOpts)
            : await axeService.analyzeMultiplePages(extraUrls);
          axeResults = this._mergeAxePageResults(axeResults, extraAxe);
        } catch (e) {
          logger.warn("Multi-page axe crawl skipped", { error: e.message });
          toolErrors.crawl = e.message;
        }
      }

      let advancedResults = null;
      const advancedUrls = [url, ...extraUrls];
      try {
        this._sendProgress(onProgress, {
          message:
            advancedUrls.length > 1
              ? `Running screen-reader, guided, and viewport checks on ${advancedUrls.length} pages...`
              : "Running screen-reader tree, guided, and viewport checks...",
          progress: 38,
        });
        const pageResults = [];
        const advancedErrors = [];
        const advancedOpts = buildToolOptions(session);
        for (const pageUrl of advancedUrls) {
          try {
            pageResults.push(
              advancedOpts
                ? await advancedAccessibilityService.analyzePage(
                    pageUrl,
                    advancedOpts,
                  )
                : await advancedAccessibilityService.analyzePage(pageUrl),
            );
          } catch (e) {
            logger.warn("Advanced accessibility audit failed for page", {
              url: pageUrl,
              error: e.message,
            });
            advancedErrors.push(`${pageUrl}: ${e.message}`);
          }
        }
        advancedResults = this._mergeAdvancedPageResults(pageResults);
        if (advancedErrors.length) {
          toolErrors.advanced = advancedErrors.join("; ");
        }
      } catch (e) {
        logger.error("Advanced accessibility audits failed", e);
        toolErrors.advanced = e.message;
      }

      const parallelAnalysisTime = Date.now() - startTime;

      logger.performance("Sequential analysis completed", {
        duration: parallelAnalysisTime,
        includedAxe: includeAxe,
        includedPa11y: includePa11y,
        includedKeyboard: includeKeyboard,
      });

      // Extract main results
      const mainResults = scanResults?.urls?.[0]?.scores || {
        performance: { score: 0 },
        accessibility: { score: 0 },
        bestPractices: { score: 0 },
        seo: { score: 0 },
      };

      // Merge all accessibility results
      let finalResults = mainResults;
      if (axeResults || pa11yResults) {
        this._sendProgress(onProgress, {
          message: "Merging accessibility results...",
          progress: 50,
        });

        finalResults = resultsMerger.mergeResults(
          {
            url,
            ...mainResults,
          },
          axeResults,
          pa11yResults,
        );

        logger.success("Combined analysis completed", {
          lighthouseScore: mainResults.accessibility?.score,
          axeScore: axeResults
            ? axeService.calculateScore(axeResults).score
            : null,
          pa11yScore: pa11yResults?.score?.score,
          combinedScore: finalResults.scores?.combined,
        });
      }

      if (!finalResults.accessibility) {
        finalResults.accessibility = {
          score: 0,
          issues: [],
          summary: { total: 0, bySource: {} },
        };
      }
      if (!Array.isArray(finalResults.accessibility.issues)) {
        finalResults.accessibility.issues = [];
      }

      // Add keyboard issues to accessibility.issues array
      if (keyboardResults && finalResults.accessibility) {
        // Convert keyboard issues to common format and add to accessibility issues
        const { convertKeyboardIssueToCommon } =
          await import("../../utils/transformers.js");

        const allKeyboardIssues = [
          ...(keyboardResults.interactiveElements?.issues || []),
          ...(keyboardResults.focusIndicators?.issues || []),
          ...(keyboardResults.keyboardTraps?.issues || []),
          ...(keyboardResults.skipLinks?.issues || []),
          ...(keyboardResults.focusManagement?.issues || []),
        ];

        const keyboardFormattedIssues = allKeyboardIssues.map(
          convertKeyboardIssueToCommon,
        );

        // Add keyboard issues to main accessibility issues
        finalResults.accessibility.issues = [
          ...finalResults.accessibility.issues,
          ...keyboardFormattedIssues,
        ];

        // Update summary
        finalResults.accessibility.summary.total +=
          keyboardFormattedIssues.length;
        finalResults.accessibility.summary.bySource.keyboard =
          keyboardFormattedIssues.length;

        // Keep full keyboard results for detailed view
        finalResults.keyboard = keyboardResults;
      }

      if (advancedResults && finalResults.accessibility) {
        const { convertSupplementalIssueToCommon } =
          await import("../../utils/transformers.js");
        const extraIssues = (advancedResults.issues || []).map(
          convertSupplementalIssueToCommon,
        );
        if (extraIssues.length) {
          finalResults.accessibility.issues = [
            ...(finalResults.accessibility.issues || []),
            ...extraIssues,
          ];
          if (finalResults.accessibility.summary) {
            finalResults.accessibility.summary.total =
              finalResults.accessibility.issues.length;
            finalResults.accessibility.summary.bySource = {
              ...(finalResults.accessibility.summary.bySource || {}),
              screenReader: extraIssues.filter((i) =>
                i.detectedBy?.includes("screen-reader"),
              ).length,
              guided: extraIssues.filter((i) =>
                i.detectedBy?.includes("guided-test"),
              ).length,
              viewport: extraIssues.filter((i) =>
                i.detectedBy?.includes("viewport"),
              ).length,
            };
          }
        }
        finalResults.advancedAccessibility = {
          screenReader: advancedResults.screenReader,
          viewport: advancedResults.viewport,
          pages: advancedResults.pages,
        };
      }

      const standards = buildStandardsEvidence(
        finalResults.accessibility?.issues || [],
      );

      // (Pa11y is now merged above along with Axe)

      // Build base response with all accessibility data
      const scannedUrls = [
        ...new Set(
          [
            ...(scanResults?.urls?.map((u) => u.url) || []),
            url,
            ...extraUrls,
          ].filter(Boolean),
        ),
      ];

      const baseResponse = {
        ...finalResults,
        standards,
        coverageLimitations: standards.limitations,
        scanStats: {
          pagesScanned: Math.max(
            scanResults?.stats?.pagesScanned || 0,
            scannedUrls.length,
          ),
          totalPages: Math.max(
            scanResults?.stats?.totalPages || 0,
            scannedUrls.length,
          ),
          scannedUrls,
        },
        toolsEnabled: {
          axe: includeAxe,
          pa11y: includePa11y,
          keyboard: includeKeyboard,
          screenReader: true,
          viewport: true,
          guided: true,
        },
        axeEnabled: includeAxe,
        axeOptions: axeOptions || undefined,
        ...(hasScanSession(session)
          ? { session: toPublicSession(session) }
          : {}),
      };

      this._sendProgress(onProgress, {
        ...baseResponse,
        progress: 70,
      });

      // Generate AI insights and fixes in parallel if requested
      let aiInsights = null;
      let aiFixes = null;

      if (includeAI) {
        const aiStartTime = Date.now();
        const aiResults = await this._runAIAnalysisParallel(
          mainResults,
          scanResults,
          onProgress,
        );
        const aiAnalysisTime = Date.now() - aiStartTime;

        logger.performance("AI analysis completed", {
          duration: aiAnalysisTime,
        });

        aiInsights = aiResults.insights;
        aiFixes = aiResults.fixes;
      }

      // Send final response
      const finalResponse = {
        ...baseResponse,
        aiInsights,
        aiFixes,
        toolErrors: Object.keys(toolErrors).length > 0 ? toolErrors : undefined,
        done: true,
        progress: 100,
      };

      logger.success("Website analysis orchestration completed", {
        url,
        includeAI,
        includeAxe,
      });

      return finalResponse;
    } catch (error) {
      logger.error("Analysis orchestration failed", error, { url });
      throw createInternalError("Analysis orchestration failed", error);
    }
  }

  /**
   * Run Lighthouse analysis
   * @private
   */
  async _runLighthouseAnalysis(url, onProgress, session = null) {
    logger.info("Running Lighthouse analysis", { url });

    const sendProgress = (progress) => {
      this._sendProgress(onProgress, progress);
    };

    try {
      const opts = buildToolOptions(session);
      const results = opts
        ? await lighthouseService.scanWebsite(url, sendProgress, opts)
        : await lighthouseService.scanWebsite(url, sendProgress);

      logger.success("Lighthouse analysis completed", {
        pagesScanned: results.stats.pagesScanned,
      });

      return results;
    } catch (error) {
      // Never let a Lighthouse failure abort the entire analysis.
      // The orchestrator's outer try/catch already records this into
      // toolErrors.lighthouse; rethrow so it's captured there.
      logger.error("Lighthouse analysis threw", error, { url });
      throw error;
    }
  }

  /**
   * Run Axe-Core analysis
   * @private
   */
  async _runAxeAnalysis(url, axeOptions = null, session = null) {
    logger.info("Running Axe-Core analysis", { url });

    const opts = buildToolOptions(session, axeOptions ? { axeOptions } : {});
    const results = opts
      ? await axeService.analyzePage(url, opts)
      : await axeService.analyzePage(url);

    logger.success("Axe-Core analysis completed", {
      violations: results.violations.length,
    });

    return results;
  }

  /**
   * Run Pa11y analysis
   * @private
   */
  async _runPa11yAnalysis(url, session = null) {
    logger.info("Running Pa11y analysis", { url });

    const opts = buildToolOptions(session);
    const results = opts
      ? await pa11yService.analyzePage(url, opts)
      : await pa11yService.analyzePage(url);

    logger.success("Pa11y analysis completed", {
      issues: results.summary.total,
      errors: results.summary.errors,
    });

    return results;
  }

  /**
   * Run Keyboard accessibility analysis
   * @private
   */
  async _runKeyboardAnalysis(url, session = null) {
    logger.info("Running keyboard accessibility analysis", { url });

    const opts = buildToolOptions(session);
    const results = opts
      ? await keyboardService.analyzePage(url, opts)
      : await keyboardService.analyzePage(url);

    logger.success("Keyboard analysis completed", {
      score: results.score.score,
      issues: results.summary.totalIssues,
    });

    return results;
  }

  /**
   * Discover extra same-origin pages when Lighthouse only scanned the start URL.
   * @private
   */
  async _discoverExtraPages(startUrl, scanResults, session = null) {
    const already = new Set(
      (scanResults?.urls || []).map((entry) => entry.url),
    );
    already.add(startUrl);

    const maxPages = Math.min(
      parseInt(process.env.MAX_PAGES_TO_SCAN, 10) || 5,
      8,
    );
    if (maxPages <= 1) return [];

    if (already.size >= maxPages) {
      return [...already].filter((pageUrl) => pageUrl !== startUrl);
    }

    if (typeof lighthouseService.discoverPages !== "function") {
      return [];
    }

    const discovered = session
      ? await lighthouseService.discoverPages(startUrl, maxPages, session)
      : await lighthouseService.discoverPages(startUrl, maxPages);
    return (discovered || []).filter((pageUrl) => pageUrl !== startUrl);
  }

  /**
   * @private
   */
  _mergeAxePageResults(primary, extras = []) {
    if (!primary) return primary;

    const extraViolations = [];
    const extraIncomplete = [];
    const extraPasses = [];

    for (const pageResult of extras) {
      if (!pageResult || pageResult.success === false) continue;
      for (const violation of pageResult.violations || []) {
        extraViolations.push({
          ...violation,
          nodes: (violation.nodes || []).map((node) => ({
            ...node,
            pageUrl: pageResult.url,
          })),
        });
      }
      extraIncomplete.push(...(pageResult.incomplete || []));
      extraPasses.push(...(pageResult.passes || []));
    }

    return {
      ...primary,
      violations: [...(primary.violations || []), ...extraViolations],
      incomplete: [...(primary.incomplete || []), ...extraIncomplete],
      passes: [...(primary.passes || []), ...extraPasses],
    };
  }

  /**
   * Combine screen-reader / reflow results from multiple pages.
   * @private
   */
  _mergeAdvancedPageResults(pageResults = []) {
    const pages = pageResults.filter(Boolean);
    const issues = pages.flatMap((page) =>
      (page.issues || []).map((issue) => ({
        ...issue,
        pageUrl: issue.pageUrl || page.url,
      })),
    );

    return {
      issues,
      pages: pages.map((page) => ({
        url: page.url,
        issueCount: page.issues?.length || 0,
        screenReader: page.screenReader,
        viewport: page.viewport,
      })),
      screenReader: {
        issueCount: issues.filter((issue) => issue.source === "screen-reader")
          .length,
      },
      viewport: {
        reflowFail: pages.some((page) => page.viewport?.reflowFail),
        smallTargets: pages.reduce(
          (count, page) => count + (page.viewport?.smallTargets || 0),
          0,
        ),
        pagesScanned: pages.length,
      },
    };
  }

  /**
   * Run AI analysis (insights and fixes) in parallel
   * @private
   */
  async _runAIAnalysisParallel(mainResults, scanResults, onProgress) {
    logger.info("Running AI analysis in parallel");

    try {
      // Collect all issues for fix generation
      const allIssues = [];
      (scanResults?.urls || []).forEach((urlResult) => {
        if (urlResult.scores) {
          // Collect issues from all categories
          ["performance", "accessibility", "bestPractices", "seo"].forEach(
            (category) => {
              if (urlResult.scores[category]?.issues) {
                allIssues.push(...urlResult.scores[category].issues);
              }
            },
          );
        }
      });

      // Run insights and fixes generation in parallel
      this._sendProgress(onProgress, {
        message: "Generating AI insights and fixes...",
        progress: 75,
      });

      const aiPromises = [aiAnalysisService.generateInsights(mainResults)];

      if (allIssues.length > 0) {
        aiPromises.push(aiAnalysisService.generateFixes(allIssues));
      }

      const [insights, fixes = null] = await Promise.all(aiPromises);

      if (insights) {
        this._sendProgress(onProgress, {
          message: "AI insights generated",
          progress: 85,
        });
      }

      if (fixes) {
        this._sendProgress(onProgress, {
          message: "AI fixes generated",
          progress: 95,
        });
      }

      logger.success("AI analysis completed", {
        hasInsights: !!insights,
        hasFixes: !!fixes,
      });

      return { insights, fixes };
    } catch (error) {
      logger.error("AI analysis failed", error);
      // Don't throw - AI is optional
      return { insights: null, fixes: null };
    }
  }

  /**
   * Run AI analysis (insights and fixes) - Legacy sequential method
   * @private
   * @deprecated Use _runAIAnalysisParallel for better performance
   */
  async _runAIAnalysis(mainResults, scanResults, onProgress) {
    logger.info("Running AI analysis");

    let insights = null;
    let fixes = null;

    try {
      // Generate AI insights
      this._sendProgress(onProgress, {
        message: "Generating AI insights...",
        progress: 75,
      });

      insights = await aiAnalysisService.generateInsights(mainResults);

      if (insights) {
        this._sendProgress(onProgress, {
          message: "AI insights generated",
          progress: 85,
        });
      }

      // Generate AI fixes for issues if available
      const allIssues = [];
      (scanResults?.urls || []).forEach((urlResult) => {
        if (urlResult.scores) {
          // Collect issues from all categories
          ["performance", "accessibility", "bestPractices", "seo"].forEach(
            (category) => {
              if (urlResult.scores[category]?.issues) {
                allIssues.push(...urlResult.scores[category].issues);
              }
            },
          );
        }
      });

      if (allIssues.length > 0) {
        this._sendProgress(onProgress, {
          message: "Generating AI-powered fixes...",
          progress: 90,
        });

        fixes = await aiAnalysisService.generateFixes(allIssues);

        if (fixes) {
          this._sendProgress(onProgress, {
            message: "AI fixes generated",
            progress: 95,
          });
        }
      }

      logger.success("AI analysis completed", {
        hasInsights: !!insights,
        hasFixes: !!fixes,
      });
    } catch (error) {
      logger.error("AI analysis failed", error);
      // Don't throw - AI is optional
    }

    return { insights, fixes };
  }

  /**
   * Send progress update
   * @private
   */
  _sendProgress(callback, data) {
    if (callback && typeof callback === "function") {
      callback(data);
    }
  }
}

export default new AnalysisOrchestratorService();
