const ALLOWED_TAGS = new Set([
  "wcag2a",
  "wcag2aa",
  "wcag2aaa",
  "wcag21a",
  "wcag21aa",
  "wcag21aaa",
  "wcag22a",
  "wcag22aa",
  "wcag22aaa",
  "best-practice",
  "section508",
  "EN-301-549",
  "experimental",
  "ACT",
  "TTv5",
]);

const RULE_ID = /^[a-z0-9][a-z0-9-]{0,79}$/i;
const ATTRIBUTE_NAME = /^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/;
const CUSTOM_TYPES = new Set(["exists", "forbidden", "has-attribute"]);
const IMPACTS = new Set(["critical", "serious", "moderate", "minor"]);

function asList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    return value
      .split(/[, \n]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function uniqueStrings(value, { max = 40, pattern, lower = false } = {}) {
  const seen = new Set();
  const result = [];
  for (const raw of asList(value)) {
    if (typeof raw !== "string") continue;
    const item = lower ? raw.trim().toLowerCase() : raw.trim();
    if (!item || item.length > 80) continue;
    if (pattern && !pattern.test(item)) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= max) break;
  }
  return result;
}

function canonicalTag(tag) {
  const lower = tag.toLowerCase();
  for (const allowed of ALLOWED_TAGS) {
    if (allowed.toLowerCase() === lower) return allowed;
  }
  return null;
}

function isSafeSelector(selector) {
  if (typeof selector !== "string") return false;
  const value = selector.trim();
  if (value.length < 1 || value.length > 200) return false;
  if (/javascript:|data:|</i.test(value) || value.includes("\0")) return false;
  return true;
}

function sanitizeCustomRules(raw) {
  if (!Array.isArray(raw)) return [];
  const rules = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== "object") continue;
    const type = String(item.type || "")
      .trim()
      .toLowerCase();
    if (!CUSTOM_TYPES.has(type)) continue;
    const selector = String(item.selector || "").trim();
    if (!isSafeSelector(selector)) continue;
    const idRaw = String(item.id || "").trim();
    const id = RULE_ID.test(idRaw)
      ? idRaw
      : `custom-${type}-${rules.length + 1}`;
    const help = String(item.help || item.message || "")
      .trim()
      .slice(0, 200);
    const impact = IMPACTS.has(item.impact) ? item.impact : "serious";
    const rule = { id, type, selector, help, impact };
    if (type === "has-attribute") {
      const attribute = String(item.attribute || "").trim();
      if (!ATTRIBUTE_NAME.test(attribute) || attribute.length > 80) continue;
      rule.attribute = attribute;
    }
    rules.push(rule);
  }
  return rules;
}

/**
 * Validate axe run options from the API, CLI, or UI.
 * Returns null when nothing custom was provided.
 * @param {Object} raw
 * @returns {Object|null}
 */
export function sanitizeAxeOptions(raw) {
  if (!raw || typeof raw !== "object") return null;

  const tags = uniqueStrings(raw.tags, { max: 20 })
    .map(canonicalTag)
    .filter(Boolean);
  const uniqueTags = [...new Set(tags)];
  const rules = uniqueStrings(raw.rules, { pattern: RULE_ID, max: 40 });
  const disableRules = uniqueStrings(raw.disableRules, {
    pattern: RULE_ID,
    max: 40,
  });
  const include = uniqueStrings(raw.include, { max: 8 }).filter(isSafeSelector);
  const exclude = uniqueStrings(raw.exclude, { max: 8 }).filter(isSafeSelector);
  const customRules = sanitizeCustomRules(raw.customRules);

  if (
    !tags.length &&
    !rules.length &&
    !disableRules.length &&
    !include.length &&
    !exclude.length &&
    !customRules.length
  ) {
    return null;
  }

  return {
    ...(uniqueTags.length ? { tags: uniqueTags } : {}),
    ...(rules.length ? { rules } : {}),
    ...(disableRules.length ? { disableRules } : {}),
    ...(include.length ? { include } : {}),
    ...(exclude.length ? { exclude } : {}),
    ...(customRules.length ? { customRules } : {}),
  };
}

export { ALLOWED_TAGS };
