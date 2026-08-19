/**
 * Advanced accessibility audits that go beyond axe/Pa11y:
 *  - Chromium accessibility tree (screen-reader name/role)
 *  - Guided heuristics (forms, headings, dialogs)
 *  - Reflow (1.4.10) and target size (2.5.8) at mobile widths
 */

import { getBrowser } from "../browser.service.js";
import logger from "../../utils/logger.js";
import { createExternalAPIError } from "../../utils/errorHandler.js";
import {
  applyPageSession,
  applyPageStorage,
} from "../../utils/scan-session.js";

const NAMED_ROLES = new Set([
  "button",
  "link",
  "textbox",
  "searchbox",
  "checkbox",
  "radio",
  "combobox",
  "listbox",
  "menuitem",
  "switch",
  "tab",
  "img",
  "image",
  "slider",
]);

/**
 * Walk a CDP Accessibility.getFullAXTree payload.
 * @param {Array<Object>} nodes
 * @returns {Array<Object>}
 */
export function analyzeAxTree(nodes = []) {
  const issues = [];
  const byId = new Map();
  for (const node of nodes) {
    if (node.nodeId != null) {
      byId.set(node.nodeId, node);
    }
  }

  const headingLevels = [];

  for (const node of nodes) {
    if (node.ignored) continue;
    const roleValue =
      typeof node.role === "string" ? node.role : node.role?.value || "";
    const nameValue =
      typeof node.name === "string" ? node.name : node.name?.value || "";
    const role = roleValue;
    const name = String(nameValue).trim();

    if (NAMED_ROLES.has(role) && !name) {
      issues.push({
        message: `Screen-reader name missing for ${role}`,
        details:
          "This control has no accessible name in the accessibility tree, so NVDA/JAWS/VoiceOver will not announce a purpose.",
        severity: role === "img" || role === "image" ? "serious" : "critical",
        wcag: role === "img" || role === "image" ? "1.1.1" : "4.1.2",
        wcagLevel: "A",
        selector: node.description?.value || role,
        recommendation:
          "Provide a visible label, aria-label, or associated <label> so the control has an accessible name.",
        source: "screen-reader",
      });
    }

    if (role === "heading") {
      const level = Number(
        node.level?.value ||
          node.properties?.find?.((p) => p.name === "level")?.value?.value ||
          0,
      );
      if (level) headingLevels.push(level);
    }
  }

  let last = 0;
  for (const level of headingLevels) {
    if (last && level > last + 1) {
      issues.push({
        message: `Heading level skipped (h${last} to h${level})`,
        details:
          "Screen-reader users navigate by heading levels. Skipping a level makes the outline harder to follow.",
        severity: "moderate",
        wcag: "1.3.1",
        wcagLevel: "A",
        selector: `h${level}`,
        recommendation: "Do not skip heading levels in the document outline.",
        source: "screen-reader",
      });
      break;
    }
    last = level;
  }

  const hasMain = nodes.some(
    (n) => !n.ignored && (n.role?.value || n.role) === "main",
  );
  if (nodes.length > 0 && !hasMain) {
    issues.push({
      message: "No main landmark in the accessibility tree",
      details:
        "A main landmark lets screen-reader users jump to primary content (WCAG 1.3.1 / 2.4.1).",
      severity: "moderate",
      wcag: "1.3.1",
      wcagLevel: "A",
      selector: "main, [role=main]",
      recommendation: 'Wrap primary content in <main> or role="main".',
      source: "screen-reader",
    });
  }

  return issues;
}

function collectGuidedIssuesInPage() {
  const issues = [];

  const controls = document.querySelectorAll(
    "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]), select, textarea",
  );
  controls.forEach((el, index) => {
    if (index > 80) return;
    const id = el.getAttribute("id");
    const labelled =
      el.getAttribute("aria-label") ||
      el.getAttribute("aria-labelledby") ||
      el.getAttribute("title") ||
      (id &&
        document.querySelector(
          `label[for="${String(id).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`,
        )) ||
      el.closest("label");
    if (!labelled) {
      issues.push({
        message: "Form control has no associated label",
        details: el.outerHTML?.slice(0, 180) || el.tagName,
        severity: "serious",
        wcag: "1.3.1",
        wcagLevel: "A",
        selector: id ? `#${id}` : el.tagName.toLowerCase(),
        recommendation:
          "Associate a <label for> or provide aria-label / aria-labelledby.",
        source: "guided-test",
      });
    }
  });

  const headings = Array.from(
    document.querySelectorAll("h1, h2, h3, h4, h5, h6"),
  );
  if (headings.length === 0) {
    issues.push({
      message: "Page has no headings",
      details:
        "Headings are the primary way screen-reader users scan a page (2.4.6).",
      severity: "serious",
      wcag: "2.4.6",
      wcagLevel: "AA",
      selector: "h1",
      recommendation: "Add a single h1 and a logical heading outline.",
      source: "guided-test",
    });
  } else if (document.querySelectorAll("h1").length === 0) {
    issues.push({
      message: "Page is missing an h1",
      details: "Most pages should have one h1 describing the topic.",
      severity: "moderate",
      wcag: "2.4.6",
      wcagLevel: "AA",
      selector: "h1",
      recommendation: "Add an h1 that matches the page title/topic.",
      source: "guided-test",
    });
  }

  let lastLevel = 0;
  headings.forEach((heading) => {
    const level = Number(heading.tagName[1]);
    if (lastLevel && level > lastLevel + 1) {
      issues.push({
        message: `Heading level skipped (${heading.tagName} after h${lastLevel})`,
        details: heading.textContent?.trim()?.slice(0, 80) || heading.tagName,
        severity: "moderate",
        wcag: "1.3.1",
        wcagLevel: "A",
        selector: heading.tagName.toLowerCase(),
        recommendation: "Do not skip heading levels.",
        source: "guided-test",
      });
    }
    lastLevel = level;
  });

  document
    .querySelectorAll("[role=dialog], dialog")
    .forEach((dialog, index) => {
      if (index > 20) return;
      const labelled =
        dialog.getAttribute("aria-label") ||
        dialog.getAttribute("aria-labelledby") ||
        dialog.querySelector("h1, h2, h3, [role=heading]");
      if (!labelled) {
        issues.push({
          message: "Dialog is missing an accessible name",
          details:
            "Modals need aria-labelledby or aria-label so screen-reader users know the dialog purpose.",
          severity: "serious",
          wcag: "4.1.2",
          wcagLevel: "A",
          selector: dialog.id ? `#${dialog.id}` : "[role=dialog]",
          recommendation:
            "Point aria-labelledby at the dialog heading, or set aria-label.",
          source: "guided-test",
        });
      }
    });

  return issues;
}

class AdvancedAccessibilityService {
  /**
   * @param {string} url
   * @returns {Promise<{ issues: Array, screenReader: Object, viewport: Object }>}
   */
  async analyzePage(url, options = {}) {
    const browser = await getBrowser();
    const page = await browser.newPage();

    try {
      logger.info("Starting advanced accessibility audits", { url });
      await page.setViewport({ width: 1920, height: 1080 });
      await applyPageSession(page, options.session, url);
      await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
      await applyPageStorage(page, options.session);
      await new Promise((resolve) => setTimeout(resolve, 1500));

      const screenReaderIssues = await this._auditScreenReader(page);
      const guidedIssues = await page.evaluate(collectGuidedIssuesInPage);
      const viewport = await this._auditViewport(page);

      const issues = [
        ...screenReaderIssues,
        ...guidedIssues,
        ...(viewport.issues || []),
      ].map((issue) => ({ ...issue, pageUrl: url }));

      logger.success("Advanced accessibility audits completed", {
        url,
        issueCount: issues.length,
      });

      return {
        url,
        issues,
        screenReader: {
          issueCount: screenReaderIssues.length,
        },
        viewport: {
          reflowFail: viewport.reflowFail,
          smallTargets: viewport.smallTargets,
        },
      };
    } catch (error) {
      logger.error("Advanced accessibility audits failed", error, { url });
      throw createExternalAPIError("Advanced accessibility", error);
    } finally {
      await browser.close();
    }
  }

  async _auditScreenReader(page) {
    try {
      const client = await page.createCDPSession();
      await client.send("Accessibility.enable");
      const { nodes } = await client.send("Accessibility.getFullAXTree");
      return analyzeAxTree(nodes || []);
    } catch (error) {
      logger.warn("Accessibility tree audit skipped", { error: error.message });
      return [];
    }
  }

  async _auditViewport(page) {
    const issues = [];

    await page.setViewport({ width: 320, height: 256, isMobile: true });
    await new Promise((resolve) => setTimeout(resolve, 400));

    const reflow = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));

    const reflowFail = reflow.scrollWidth > reflow.clientWidth + 8;
    if (reflowFail) {
      issues.push({
        message: "Content does not reflow at 320px width",
        details: `Document scroll width ${reflow.scrollWidth}px exceeds viewport ${reflow.clientWidth}px (WCAG 1.4.10).`,
        severity: "serious",
        wcag: "1.4.10",
        wcagLevel: "AA",
        selector: "html",
        recommendation:
          "Avoid horizontal scrolling at 320 CSS pixels. Use responsive layouts instead of fixed widths.",
        source: "viewport",
      });
    }

    await page.setViewport({ width: 375, height: 667, isMobile: true });
    await new Promise((resolve) => setTimeout(resolve, 300));

    const smallTargets = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          "a, button, input, select, textarea, [role=button], [role=link]",
        ),
      )
        .slice(0, 150)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          return {
            w: rect.width,
            h: rect.height,
            selector: el.id
              ? `#${el.id}`
              : el.tagName.toLowerCase() +
                (el.className ? `.${String(el.className).split(" ")[0]}` : ""),
          };
        })
        .filter((t) => t.w > 0 && t.h > 0 && (t.w < 24 || t.h < 24)),
    );

    if (smallTargets.length > 0) {
      issues.push({
        message: `${smallTargets.length} interactive control(s) smaller than 24×24px`,
        details:
          "WCAG 2.2 2.5.8 Target Size (Minimum) requires 24 CSS pixels unless an equivalent larger control exists.",
        severity: "serious",
        wcag: "2.5.8",
        wcagLevel: "AA",
        selector: smallTargets[0].selector,
        recommendation:
          "Increase padding or hit area so pointer/touch targets are at least 24×24 CSS pixels.",
        source: "viewport",
      });
    }

    return { issues, reflowFail, smallTargets: smallTargets.length };
  }
}

export default new AdvancedAccessibilityService();
