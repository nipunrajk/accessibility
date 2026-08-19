/**
 * Map automated issues onto WCAG 2.2, revised Section 508, and EN 301 549.
 * This is an evidence pack for engineering — not a legal VPAT or
 * conformance certificate.
 */

const COVERAGE_LIMITATIONS = [
  "Automated checks do not replace testing with NVDA, JAWS, or VoiceOver.",
  "This report is not a VPAT, ACR, or legal WCAG / EAA / ADA conformance claim.",
  "PDF documents and native iOS / Android apps are not scanned.",
  "Authenticated flows, modals after login, and multi-step wizards need their own scans.",
  "Pa11y / HTML_CodeSniffer evaluates WCAG 2.0 AA; axe-core is the WCAG 2.2 source of truth.",
];

function uniqueCriteria(issues) {
  const set = new Set();
  for (const issue of issues || []) {
    const list = Array.isArray(issue.wcagCriteria)
      ? issue.wcagCriteria
      : issue.wcag
        ? [issue.wcag]
        : [];
    for (const item of list) {
      if (item && item !== "Unknown" && item !== "best-practice") {
        set.add(String(item));
      }
    }
  }
  return [...set].sort();
}

function issueCountForCriteria(issues, criteria) {
  return (issues || []).filter((issue) => {
    const list = Array.isArray(issue.wcagCriteria)
      ? issue.wcagCriteria
      : issue.wcag
        ? [issue.wcag]
        : [];
    return list.some((item) => criteria.includes(String(item)));
  }).length;
}

/**
 * @param {Array<Object>} issues
 * @returns {Object}
 */
export function buildStandardsEvidence(issues = []) {
  const failedCriteria = uniqueCriteria(issues);
  const automatedGapCount = issues.filter(
    (issue) => !issue.requiresManualCheck,
  ).length;
  const manualReviewCount = issues.filter(
    (issue) => issue.requiresManualCheck,
  ).length;

  const status = failedCriteria.length ? "gaps-found" : "no-automated-gaps";

  return {
    generatedAt: new Date().toISOString(),
    status,
    summary: {
      failedCriteriaCount: failedCriteria.length,
      automatedIssueCount: automatedGapCount,
      needsManualReview: manualReviewCount,
    },
    wcag22: {
      name: "WCAG 2.2",
      target: "Level AA",
      mapping: "Direct (axe-core tags wcag2a/aa, wcag21a/aa, wcag22a/aa)",
      status,
      failedCriteria,
      issueCount: issues.length,
    },
    section508: {
      name: "Section 508 (Revised)",
      target: "WCAG 2.0 Level AA mapping",
      mapping:
        "Revised 508 incorporates WCAG 2.0 AA. Failed WCAG A/AA criteria below are 508 gaps.",
      status,
      failedCriteria,
      issueCount: issueCountForCriteria(issues, failedCriteria),
    },
    en301549: {
      name: "EN 301 549",
      target: "WCAG 2.1 / 2.2 Level AA mapping (EU EAA)",
      mapping:
        "EN 301 549 web requirements largely follow WCAG 2.1 AA; 2.2 AA is the current EAA target.",
      status,
      failedCriteria,
      issueCount: issues.length,
    },
    limitations: COVERAGE_LIMITATIONS,
  };
}

export { COVERAGE_LIMITATIONS };
