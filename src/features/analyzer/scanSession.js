export function parseScanSessionInput(raw) {
  const text = String(raw || "").trim();
  if (!text) return { session: null, error: null };
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { session: null, error: "Session JSON must be an object" };
    }
    return { session: parsed, error: null };
  } catch {
    return { session: null, error: "Session JSON is invalid" };
  }
}
