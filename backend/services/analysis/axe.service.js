import { AxePuppeteer } from "axe-puppeteer";
import logger from "../../utils/logger.js";
import { getBrowser } from "../browser.service.js";
import { createExternalAPIError } from "../../utils/errorHandler.js";
import { sanitizeAxeOptions } from "../../utils/axe-options.js";
import {
  applyPageSession,
  applyPageStorage,
} from "../../utils/scan-session.js";

class AxeService {
  constructor() {
    // Default Axe configuration
    this.defaultAxeConfig = {
      runOnly: {
        type: "tag",
        values: [
          "wcag2a",
          "wcag2aa",
          "wcag21a",
          "wcag21aa",
          "wcag22a",
          "wcag22aa",
          "best-practice",
          "section508",
          "EN-301-549",
        ],
      },
      resultTypes: ["violations", "incomplete", "passes"],
      timeout: 30000,
    };
    this.fallbackAxeTags = [
      "wcag2a",
      "wcag2aa",
      "wcag21a",
      "wcag21aa",
      "wcag22aa",
    ];
  }

  /**
   * Analyze a single page with Axe-Core
   * @param {string} url - URL to analyze
   * @param {Object} options - Analysis options
   * @returns {Promise<Object>} Axe analysis results
   */
  async analyzePage(url, options = {}) {
    const browser = await getBrowser();
    const page = await browser.newPage();

    try {
      logger.info("Starting Axe-Core analysis", { url });

      // Navigate to page
      await page.setViewport({ width: 1920, height: 1080 });
      await applyPageSession(page, options.session, url);
      await page.goto(url, {
        waitUntil: "networkidle2",
        timeout: 30000,
      });
      await applyPageStorage(page, options.session);

      // Wait for page to be fully loaded
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Wait for dynamic content if specified
      if (options.waitForSelector) {
        await page.waitForSelector(options.waitForSelector, {
          timeout: 10000,
        });
      }

      // Inject axe-core if not already present
      await page.addScriptTag({
        url: "https://unpkg.com/axe-core@4.10.3/axe.min.js",
      });

      // Wait for axe to be available
      await page.waitForFunction(() => typeof window.axe !== "undefined");

      const axeOptions = sanitizeAxeOptions(options.axeOptions);
      let results;
      try {
        results = await this._createAxeRunner(page, axeOptions).analyze();
      } catch (tagError) {
        logger.warn(
          "Axe run with extended tags failed, retrying WCAG AA tags only",
          { error: tagError.message },
        );
        results = await this._createAxeRunner(page, {
          ...axeOptions,
          tags: this.fallbackAxeTags,
          rules: undefined,
        }).analyze();
      }

      const customViolations = await this._runCustomChecks(
        page,
        axeOptions?.customRules,
      );
      if (customViolations.length) {
        results.violations = [
          ...(results.violations || []),
          ...customViolations,
        ];
      }

      logger.success("Axe-Core analysis completed", {
        url,
        violations: results.violations.length,
        incomplete: results.incomplete.length,
        passes: results.passes.length,
      });

      return {
        url,
        timestamp: new Date().toISOString(),
        violations: results.violations,
        incomplete: results.incomplete,
        passes: results.passes,
        inapplicable: results.inapplicable,
        testEngine: results.testEngine,
        testRunner: results.testRunner,
        testEnvironment: results.testEnvironment,
      };
    } catch (error) {
      logger.error("Axe-Core analysis failed", error, { url });
      throw createExternalAPIError("Axe-Core", error);
    } finally {
      await browser.close();
    }
  }

  /**
   * Analyze multiple pages
   * @param {Array<string>} urls - URLs to analyze
   * @param {Object} options - Analysis options
   * @param {Function} progressCallback - Progress callback
   * @returns {Promise<Array>} Array of analysis results
   */
  async analyzeMultiplePages(urls, options = {}, progressCallback = null) {
    const results = [];
    const totalPages = urls.length;

    logger.info("Starting multi-page Axe-Core analysis", {
      totalPages,
    });

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];

      try {
        const result = await this.analyzePage(url, options);
        results.push(result);

        if (progressCallback) {
          progressCallback({
            current: i + 1,
            total: totalPages,
            url,
            success: true,
          });
        }
      } catch (error) {
        logger.error("Failed to analyze page", error, { url });
        results.push({
          url,
          error: error.message,
          success: false,
        });

        if (progressCallback) {
          progressCallback({
            current: i + 1,
            total: totalPages,
            url,
            success: false,
            error: error.message,
          });
        }
      }
    }

    logger.success("Multi-page Axe-Core analysis completed", {
      totalPages,
      successful: results.filter((r) => r.success !== false).length,
      failed: results.filter((r) => r.success === false).length,
    });

    return results;
  }

  /**
   * Analyze with specific WCAG level
   * @param {string} url - URL to analyze
   * @param {string} level - WCAG level ('A', 'AA', 'AAA')
   * @returns {Promise<Object>} Analysis results
   */
  async analyzeByWCAGLevel(url, level = "AA") {
    const tagMap = {
      A: ["wcag2a", "wcag21a", "wcag22a"],
      AA: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      AAA: [
        "wcag2a",
        "wcag2aa",
        "wcag2aaa",
        "wcag21a",
        "wcag21aa",
        "wcag21aaa",
        "wcag22aa", // WCAG 2.2 AA (no AAA tags yet in axe-core)
      ],
    };

    const tags = tagMap[level.toUpperCase()] || tagMap.AA;

    return this.analyzePage(url, {
      axeOptions: { tags },
    });
  }

  /**
   * Get only violations (faster, no passes/incomplete)
   * @param {string} url - URL to analyze
   * @returns {Promise<Object>} Violations only
   */
  async getViolationsOnly(url) {
    return this.analyzePage(url, {
      axeConfig: {
        resultTypes: ["violations"],
      },
    });
  }

  /**
   * Analyze specific element on page
   * @param {string} url - URL to analyze
   * @param {string} selector - CSS selector to analyze
   * @returns {Promise<Object>} Analysis results for element
   */
  async analyzeElement(url, selector) {
    const browser = await getBrowser();
    const page = await browser.newPage();

    try {
      await page.goto(url, { waitUntil: "networkidle2" });

      // Check if element exists
      const elementExists = await page.$(selector);
      if (!elementExists) {
        throw new Error(`Element not found: ${selector}`);
      }

      // Run Axe on specific element
      const results = await new AxePuppeteer(page).include(selector).analyze();

      return {
        url,
        selector,
        violations: results.violations,
        incomplete: results.incomplete,
        passes: results.passes,
      };
    } finally {
      await browser.close();
    }
  }

  /**
   * Get all available Axe rules
   * @returns {Promise<Array>} List of all Axe rules
   */
  async getAvailableRules() {
    const browser = await getBrowser();
    const page = await browser.newPage();

    try {
      // Create a blank page to get rules
      await page.goto("about:blank");

      const rules = await page.evaluate(() => {
        return window.axe.getRules();
      });

      return rules;
    } finally {
      await browser.close();
    }
  }

  /**
   * Calculate accessibility score from Axe results
   * @param {Object} results - Axe analysis results
   * @returns {Object} Score breakdown
   */
  calculateScore(results) {
    if (!results) {
      return {
        score: 0,
        violations: 0,
        incomplete: 0,
        passes: 0,
        criticalIssues: 0,
        seriousIssues: 0,
        moderateIssues: 0,
        minorIssues: 0,
      };
    }

    const { violations = [], incomplete = [], passes = [] } = results;

    // Weight violations by impact
    const impactWeights = {
      critical: 10,
      serious: 7,
      moderate: 4,
      minor: 1,
    };

    let totalWeight = 0;
    let violationWeight = 0;

    violations.forEach((violation) => {
      const weight = impactWeights[violation.impact] || 1;
      const nodeCount = violation.nodes.length;
      violationWeight += weight * nodeCount;
      totalWeight += weight * nodeCount;
    });

    // Add incomplete as half weight
    incomplete.forEach((item) => {
      const weight = (impactWeights[item.impact] || 1) * 0.5;
      const nodeCount = item.nodes.length;
      totalWeight += weight * nodeCount;
    });

    // Add passes
    passes.forEach(() => {
      totalWeight += 1;
    });

    // Calculate score (0-100)
    const score =
      totalWeight > 0
        ? Math.round(((totalWeight - violationWeight) / totalWeight) * 100)
        : 100;

    return {
      score,
      violations: violations.length,
      incomplete: incomplete.length,
      passes: passes.length,
      criticalIssues: violations.filter((v) => v.impact === "critical").length,
      seriousIssues: violations.filter((v) => v.impact === "serious").length,
      moderateIssues: violations.filter((v) => v.impact === "moderate").length,
      minorIssues: violations.filter((v) => v.impact === "minor").length,
    };
  }

  _createAxeRunner(page, spec = null) {
    let runner = new AxePuppeteer(page);
    const tags = spec?.tags?.length
      ? spec.tags
      : this.defaultAxeConfig.runOnly.values;

    if (spec?.rules?.length && typeof runner.withRules === "function") {
      runner = runner.withRules(spec.rules);
    } else if (typeof runner.withTags === "function") {
      runner = runner.withTags(tags);
    } else if (typeof runner.configure === "function") {
      runner = runner.configure({
        ...this.defaultAxeConfig,
        runOnly: {
          type: spec?.rules?.length ? "rule" : "tag",
          values: spec?.rules?.length ? spec.rules : tags,
        },
      });
    }

    if (
      spec?.disableRules?.length &&
      typeof runner.disableRules === "function"
    ) {
      runner = runner.disableRules(spec.disableRules);
    }

    for (const selector of spec?.include || []) {
      if (typeof runner.include === "function") {
        runner = runner.include(selector);
      }
    }
    for (const selector of spec?.exclude || []) {
      if (typeof runner.exclude === "function") {
        runner = runner.exclude(selector);
      }
    }

    if (typeof runner.options === "function") {
      runner = runner.options({
        resultTypes: this.defaultAxeConfig.resultTypes,
      });
    }

    return runner;
  }

  async _runCustomChecks(page, rules = []) {
    if (!rules?.length) return [];
    try {
      return await page.evaluate((checks) => {
        const toViolation = (check, el) => ({
          id: check.id,
          impact: check.impact || "serious",
          description: check.help || "Custom accessibility rule failed",
          help: check.help || "Custom accessibility rule failed",
          helpUrl: "",
          tags: ["custom"],
          nodes: [
            {
              html: el ? el.outerHTML?.slice(0, 300) : "",
              target: [check.selector],
            },
          ],
        });

        const violations = [];
        for (const check of checks) {
          let nodes;
          try {
            nodes = Array.from(document.querySelectorAll(check.selector));
          } catch {
            continue;
          }

          if (check.type === "exists" && nodes.length === 0) {
            violations.push(toViolation(check, document.documentElement));
          } else if (check.type === "forbidden") {
            nodes.slice(0, 20).forEach((el) => {
              violations.push(toViolation(check, el));
            });
          } else if (check.type === "has-attribute") {
            nodes
              .filter((el) => !el.hasAttribute(check.attribute))
              .slice(0, 20)
              .forEach((el) => {
                violations.push(toViolation(check, el));
              });
          }
        }
        return violations;
      }, rules);
    } catch (error) {
      logger.warn("Custom axe checks skipped", { error: error.message });
      return [];
    }
  }
}

export default new AxeService();
