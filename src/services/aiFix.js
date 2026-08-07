import apiService from "./api/api.service.js";
import aiAPI from "./api/ai.api.js";

/**
 * Function to get fix suggestions for issues using backend AI service
 * Delegates to centralized AI API singleton
 */
export const getFixSuggestions = async (issues) => {
  try {
    const suggestions = await aiAPI.getFixes(issues);
    if (!suggestions) {
      throw new Error("AI service returned empty suggestions");
    }
    return suggestions;
  } catch (error) {
    const wrapped = new Error(
      "Failed to get fix suggestions: " + error.message,
      { cause: error },
    );
    wrapped.code = error.code ?? null;
    wrapped.status = error.status ?? null;
    throw wrapped;
  }
};

/**
 * Function to validate and apply fixes
 */
export const applyFix = async (issue, fixSuggestion) => {
  try {
    if (!fixSuggestion || !fixSuggestion.code) {
      throw new Error("Invalid fix suggestion");
    }

    // Simulate API delay
    await new Promise((resolve) => setTimeout(resolve, 1500));

    return {
      success: true,
      message: "Fix applied successfully",
      changes: fixSuggestion.code,
    };
  } catch (error) {
    throw new Error("Failed to apply fix: " + error.message, { cause: error });
  }
};

/**
 * Function to generate direct element selector
 */
const generateDirectSelector = (element) => {
  if (!element) return null;

  const targetElement = element.querySelector ? element : element.element;
  if (!targetElement) return null;

  const tagName = targetElement.tagName
    ? targetElement.tagName.toLowerCase()
    : targetElement.nodeName?.toLowerCase() || "div";

  const id = targetElement.id || targetElement.getAttribute?.("id");
  if (id) {
    return `#${id}`;
  }

  const classList =
    targetElement.classList ||
    (targetElement.className ? targetElement.className.split(" ") : []) ||
    targetElement.getAttribute?.("class")?.split(" ") ||
    [];

  if (classList.length > 0) {
    const uniqueClasses = Array.from(new Set(classList))
      .filter((cls) => cls && cls.trim())
      .map((cls) => `.${cls.trim()}`);
    if (uniqueClasses.length > 0) {
      return `${tagName}${uniqueClasses.join("")}`;
    }
  }

  const attributes = ["src", "href", "role", "type", "name"].filter(
    (attr) => targetElement.getAttribute?.(attr) || targetElement[attr],
  );

  if (attributes.length > 0) {
    const attr = attributes[0];
    const value = targetElement.getAttribute?.(attr) || targetElement[attr];
    const attrValue =
      attr === "src" || attr === "href" ? value.split("/").pop() : value;
    return `${tagName}[${attr}="${attrValue}"]`;
  }

  const uniqueId = Math.random().toString(36).substr(2, 9);
  const dataAttr = `data-element="${tagName}-${uniqueId}"`;
  if (targetElement.setAttribute) {
    targetElement.setAttribute("data-element", `${tagName}-${uniqueId}`);
  }
  return `${tagName}[${dataAttr}]`;
};

/**
 * Function to get affected elements based on issue type
 */
export const getAffectedElements = async (url, issueType) => {
  try {
    const getSelector = (type) => {
      switch (type) {
        case "missing-alt":
          return {
            baseSelector: 'img:not([alt]), img[alt=""]',
            targetTag: "img",
            directOnly: true,
          };
        case "image-size":
          return {
            baseSelector: "img[src]:not([width]):not([height])",
            targetTag: "img",
            directOnly: true,
          };
        case "color-contrast":
          return {
            baseSelector: `
              p, h1, h2, h3, h4, h5, h6, span, a, button, label, li, td, th, 
              div[class*="text"], div[class*="title"], div[class*="heading"],
              *[style*="color"]
            `,
            targetTag: [
              "p",
              "h1",
              "h2",
              "h3",
              "h4",
              "h5",
              "h6",
              "span",
              "a",
              "button",
              "label",
              "div",
            ],
            directOnly: true,
          };
        case "keyboard-nav":
          return {
            baseSelector: `
              a, button, input, select, textarea,
              [role="button"], [role="link"], [role="tab"],
              [tabindex]
            `,
            targetTag: ["a", "button", "input", "select", "textarea"],
            directOnly: true,
          };
        case "aria-label":
          return {
            baseSelector: `
              button, a[href], input, select, textarea,
              [role], [aria-label], [aria-labelledby]
            `,
            targetTag: ["button", "a", "input", "select", "textarea"],
            directOnly: true,
          };
        case "form-label":
          return {
            baseSelector: `
              input:not([type="hidden"]), select, textarea,
              [role="textbox"], [role="combobox"], [role="listbox"]
            `,
            targetTag: ["input", "select", "textarea"],
            directOnly: true,
          };
        case "heading-order":
          return {
            baseSelector: "h1, h2, h3, h4, h5, h6",
            targetTag: ["h1", "h2", "h3", "h4", "h5", "h6"],
            directOnly: true,
          };
        case "link-text":
          return {
            baseSelector: "a[href], [role='link']",
            targetTag: ["a"],
            directOnly: true,
          };
        default:
          return {
            baseSelector: "*[data-accessibility-issue]",
            targetTag: "*",
            directOnly: true,
          };
      }
    };

    const selectorInfo = getSelector(issueType);

    const response = await apiService.post("/api/analyze-elements", {
      url,
      selector: selectorInfo.baseSelector,
      targetTag: selectorInfo.targetTag,
      directOnly: selectorInfo.directOnly,
    });

    const elementsData = response?.elements || [];
    const elements = elementsData.map((element) => {
      const directSelector = generateDirectSelector(element);
      return {
        ...element,
        selector: directSelector,
        directSelector,
        originalSelector: element.selector,
      };
    });

    return elements;
  } catch (error) {
    throw new Error("Failed to get affected elements: " + error.message, {
      cause: error,
    });
  }
};

/**
 * Enhanced validation function
 */
export const validateFix = async (issue, appliedFix, element) => {
  try {
    const elementSelector = element.directSelector;

    const response = await apiService.post("/api/validate-fix", {
      issue,
      element: {
        ...element,
        selector: elementSelector,
      },
      fix: appliedFix,
      validationType: issue.type,
    });

    return {
      success: response.success ?? true,
      message: response.message || "Fix has been validated successfully",
      details: response.details || {},
      selector: elementSelector,
    };
  } catch (error) {
    throw new Error("Failed to validate fix: " + error.message, {
      cause: error,
    });
  }
};
