import { useState } from "react";
import { emptyAxeOptionsState, persistAxeOptionsState } from "./axeOptions.js";

export default function AxeOptionsPanel({ value, onChange }) {
  const state = value || emptyAxeOptionsState();
  const [open, setOpen] = useState(() => {
    const saved = value || emptyAxeOptionsState();
    return Boolean(
      saved.preset !== "default" ||
      saved.disableRules ||
      saved.rules ||
      saved.exclude ||
      saved.customRules?.length,
    );
  });

  const update = (next) => {
    const merged = { ...state, ...next };
    onChange(merged);
    persistAxeOptionsState(merged);
  };

  const addCustomRule = () => {
    update({
      customRules: [
        ...(state.customRules || []),
        {
          type: "exists",
          selector: "",
          attribute: "",
          help: "",
          impact: "serious",
        },
      ],
    });
  };

  const updateCustomRule = (index, patch) => {
    update({
      customRules: state.customRules.map((rule, i) =>
        i === index ? { ...rule, ...patch } : rule,
      ),
    });
  };

  const removeCustomRule = (index) => {
    update({
      customRules: state.customRules.filter((_, i) => i !== index),
    });
  };

  return (
    <div className="mt-4 border-t pt-4">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="text-sm font-medium text-primary hover:underline"
      >
        {open ? "Hide axe rules" : "Custom axe rules"}
      </button>
      {open && (
        <div className="mt-3 space-y-4 text-sm">
          <p className="text-muted-foreground">
            Override which axe-core checks run. Leave the preset on Default to
            keep WCAG 2.2, Section 508, EN 301 549, and best-practice tags.
          </p>
          <label className="block">
            <span className="mb-1 block text-muted-foreground">Tag preset</span>
            <select
              value={state.preset}
              onChange={(e) => update({ preset: e.target.value })}
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            >
              <option value="default">Default (built-in tags)</option>
              <option value="wcag22aa">WCAG 2.2 A + AA only</option>
              <option value="wcag22a">WCAG 2.2 A only</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-4">
            {state.preset !== "default" &&
              Object.keys(state.extraTags).map((tag) => (
                <label key={tag} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(state.extraTags[tag])}
                    onChange={(e) =>
                      update({
                        extraTags: {
                          ...state.extraTags,
                          [tag]: e.target.checked,
                        },
                      })
                    }
                  />
                  {tag}
                </label>
              ))}
          </div>
          <label className="block">
            <span className="mb-1 block text-muted-foreground">
              Disable rule IDs (comma-separated)
            </span>
            <input
              value={state.disableRules}
              onChange={(e) => update({ disableRules: e.target.value })}
              placeholder="color-contrast, image-alt"
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-muted-foreground">
              Only these rule IDs (optional)
            </span>
            <input
              value={state.rules}
              onChange={(e) => update({ rules: e.target.value })}
              placeholder="button-name, html-has-lang"
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-muted-foreground">
              Exclude selectors
            </span>
            <input
              value={state.exclude}
              onChange={(e) => update({ exclude: e.target.value })}
              placeholder="#cookie-banner, .ads"
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            />
          </label>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-muted-foreground">Custom checks</span>
              <button
                type="button"
                onClick={addCustomRule}
                className="text-primary hover:underline"
              >
                Add check
              </button>
            </div>
            {(state.customRules || []).map((rule, index) => (
              <div
                key={index}
                className="mb-2 grid gap-2 rounded-lg border p-3 sm:grid-cols-2"
              >
                <select
                  value={rule.type}
                  onChange={(e) =>
                    updateCustomRule(index, { type: e.target.value })
                  }
                  className="h-10 rounded-lg border border-input bg-background px-3"
                >
                  <option value="exists">Must exist</option>
                  <option value="forbidden">Must not exist</option>
                  <option value="has-attribute">Must have attribute</option>
                </select>
                <input
                  value={rule.selector}
                  onChange={(e) =>
                    updateCustomRule(index, { selector: e.target.value })
                  }
                  placeholder="main, [role=main]"
                  className="h-10 rounded-lg border border-input bg-background px-3"
                />
                {rule.type === "has-attribute" && (
                  <input
                    value={rule.attribute}
                    onChange={(e) =>
                      updateCustomRule(index, { attribute: e.target.value })
                    }
                    placeholder="lang"
                    className="h-10 rounded-lg border border-input bg-background px-3"
                  />
                )}
                <input
                  value={rule.help}
                  onChange={(e) =>
                    updateCustomRule(index, { help: e.target.value })
                  }
                  placeholder="What should testers see?"
                  className="h-10 rounded-lg border border-input bg-background px-3"
                />
                <button
                  type="button"
                  onClick={() => removeCustomRule(index)}
                  className="text-left text-destructive hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
