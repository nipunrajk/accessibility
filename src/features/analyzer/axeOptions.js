const STORAGE_KEY = "fastfix.axeOptions";

const TAG_PRESETS = {
  default: [],
  wcag22aa: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"],
  wcag22a: ["wcag2a", "wcag21a", "wcag22a"],
};

export function emptyAxeOptionsState() {
  return {
    preset: "default",
    extraTags: {
      "best-practice": false,
      section508: false,
      "EN-301-549": false,
    },
    disableRules: "",
    rules: "",
    exclude: "",
    customRules: [],
  };
}

export function loadAxeOptionsState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyAxeOptionsState();
    return { ...emptyAxeOptionsState(), ...JSON.parse(raw) };
  } catch {
    return emptyAxeOptionsState();
  }
}

export function persistAxeOptionsState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota / private mode
  }
}

export function buildAxeOptionsPayload(state) {
  if (!state) return null;
  const tags = [
    ...(TAG_PRESETS[state.preset] || []),
    ...(state.preset !== "default"
      ? Object.entries(state.extraTags || {})
          .filter(([, on]) => on)
          .map(([tag]) => tag)
      : []),
  ];
  const customRules = (state.customRules || [])
    .filter((rule) => rule.selector?.trim())
    .map((rule) => ({
      type: rule.type,
      selector: rule.selector.trim(),
      attribute: rule.attribute?.trim() || undefined,
      help: rule.help?.trim() || undefined,
      impact: rule.impact || "serious",
    }));

  const payload = {
    ...(tags.length ? { tags } : {}),
    ...(state.rules?.trim() ? { rules: state.rules } : {}),
    ...(state.disableRules?.trim() ? { disableRules: state.disableRules } : {}),
    ...(state.exclude?.trim() ? { exclude: state.exclude } : {}),
    ...(customRules.length ? { customRules } : {}),
  };
  return Object.keys(payload).length ? payload : null;
}
