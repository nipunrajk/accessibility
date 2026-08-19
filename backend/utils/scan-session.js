const COOKIE_NAME = /^[\w!#$%&'*+.^`|~-]{1,80}$/;
const HEADER_NAME = /^[a-zA-Z0-9!#$%&'*+.^_`|~-]{1,80}$/;
const MAX_COOKIES = 40;
const MAX_HEADERS = 20;
const MAX_VALUE = 4096;

function asCookies(raw) {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.cookies)) return raw.cookies;
  if (Array.isArray(raw?.storageState?.cookies))
    return raw.storageState.cookies;
  return [];
}

function asOrigins(raw) {
  const origins = raw?.origins || raw?.storageState?.origins;
  if (!Array.isArray(origins)) return [];
  return origins
    .slice(0, 10)
    .map((origin) => {
      if (!origin?.origin || typeof origin.origin !== "string") return null;
      if (!/^https?:\/\//i.test(origin.origin)) return null;
      const localStorage = Array.isArray(origin.localStorage)
        ? origin.localStorage
            .slice(0, 40)
            .filter(
              (item) =>
                item &&
                typeof item.name === "string" &&
                item.name.length <= 80 &&
                typeof item.value === "string" &&
                item.value.length <= MAX_VALUE,
            )
            .map((item) => ({ name: item.name, value: item.value }))
        : [];
      return { origin: origin.origin.replace(/\/$/, ""), localStorage };
    })
    .filter(Boolean);
}

function sanitizeCookie(raw, pageUrl) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name || "").trim();
  const value = String(raw.value ?? "");
  if (!COOKIE_NAME.test(name) || value.length > MAX_VALUE) return null;
  if (/[\0\r\n]/.test(name) || /[\0\r\n]/.test(value)) return null;

  const cookie = { name, value };
  if (typeof raw.domain === "string" && raw.domain.length < 253) {
    cookie.domain = raw.domain.replace(/^\./, "");
  }
  if (typeof raw.path === "string" && raw.path.startsWith("/")) {
    cookie.path = raw.path.slice(0, 200);
  }
  // Puppeteer rejects cookies that set both url and domain.
  if (!cookie.domain) {
    if (typeof raw.url === "string" && /^https?:\/\//i.test(raw.url)) {
      cookie.url = raw.url;
    } else if (pageUrl) {
      cookie.url = pageUrl;
    }
  } else if (!cookie.path) {
    cookie.path = "/";
  }
  if (typeof raw.httpOnly === "boolean") cookie.httpOnly = raw.httpOnly;
  if (typeof raw.secure === "boolean") cookie.secure = raw.secure;
  if (["Strict", "Lax", "None"].includes(raw.sameSite)) {
    cookie.sameSite = raw.sameSite;
  }
  if (typeof raw.expires === "number" && raw.expires > 0) {
    cookie.expires = raw.expires;
  }
  return cookie;
}

function sanitizeHeaders(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const headers = {};
  for (const [key, value] of Object.entries(raw).slice(0, MAX_HEADERS)) {
    if (!HEADER_NAME.test(key)) continue;
    const headerValue = String(value ?? "");
    if (!headerValue || headerValue.length > MAX_VALUE) continue;
    if (/[\0\r\n]/.test(headerValue)) continue;
    headers[key] = headerValue;
  }
  return headers;
}

/**
 * @param {Object} raw
 * @param {string} [pageUrl]
 * @returns {Object|null}
 */
export function sanitizeScanSession(raw, pageUrl) {
  if (!raw || typeof raw !== "object") return null;
  const cookies = asCookies(raw)
    .slice(0, MAX_COOKIES)
    .map((cookie) => sanitizeCookie(cookie, pageUrl))
    .filter(Boolean);
  const origins = asOrigins(raw);
  const headers = sanitizeHeaders(raw.headers);
  if (!cookies.length && !origins.length && !Object.keys(headers).length) {
    return null;
  }
  return {
    ...(cookies.length ? { cookies } : {}),
    ...(origins.length ? { origins } : {}),
    ...(Object.keys(headers).length ? { headers } : {}),
  };
}

export function hasScanSession(session) {
  return Boolean(
    session?.cookies?.length ||
    session?.origins?.length ||
    (session?.headers && Object.keys(session.headers).length),
  );
}

export function cookiesToHeader(cookies = []) {
  return cookies
    .filter((cookie) => cookie?.name)
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");
}

export function sessionHeaders(session) {
  if (!hasScanSession(session)) return {};
  const headers = { ...(session.headers || {}) };
  const cookie = cookiesToHeader(session.cookies);
  if (cookie) headers.Cookie = cookie;
  return headers;
}

export function buildToolOptions(session, extra = {}) {
  const options = { ...extra };
  if (hasScanSession(session)) options.session = session;
  return Object.keys(options).length ? options : null;
}

export function toPublicSession(session) {
  if (!hasScanSession(session)) {
    return { configured: false, cookieCount: 0 };
  }
  return {
    configured: true,
    cookieCount: session.cookies?.length || 0,
    headerCount: Object.keys(session.headers || {}).length,
    originCount: session.origins?.length || 0,
  };
}

/**
 * Apply cookies and extra headers before navigation.
 * @param {import('puppeteer').Page} page
 * @param {Object|null} session
 * @param {string} pageUrl
 */
export async function applyPageSession(page, session, pageUrl) {
  if (!hasScanSession(session) || !page) return;
  if (session.headers && Object.keys(session.headers).length) {
    await page.setExtraHTTPHeaders(session.headers);
  }
  if (session.cookies?.length) {
    const cookies = session.cookies.map((cookie) =>
      sanitizeCookie(cookie, pageUrl),
    );
    await page.setCookie(...cookies.filter(Boolean));
  }
}

/**
 * Apply origin-scoped localStorage after the page has loaded.
 * @param {import('puppeteer').Page} page
 * @param {Object|null} session
 */
export async function applyPageStorage(page, session) {
  if (!session?.origins?.length || !page) return;
  const current = page.url();
  for (const origin of session.origins) {
    if (!current.startsWith(origin.origin)) continue;
    await page.evaluate((items) => {
      for (const item of items) {
        try {
          window.localStorage.setItem(item.name, item.value);
        } catch {
          // ignore quota / disabled storage
        }
      }
    }, origin.localStorage || []);
  }
}
