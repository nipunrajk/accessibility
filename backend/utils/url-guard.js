import dns from "node:dns/promises";
import net from "node:net";
import { ValidationError } from "../middleware/errorHandler.js";

/**
 * SSRF guard: rejects URLs whose host is (or resolves to) a loopback,
 * private, link-local or otherwise non-public address.
 * Set ALLOW_PRIVATE_TARGETS=true to scan local/internal sites on a trusted,
 * single-user deployment.
 */

function ipv4Private(ip) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function isPrivateAddress(address) {
  let ip = address.replace(/^\[|\]$/g, "").toLowerCase();
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) ip = mapped[1];
  const hexMapped = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMapped) {
    const hi = parseInt(hexMapped[1], 16);
    const lo = parseInt(hexMapped[2], 16);
    ip = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }
  const family = net.isIP(ip);
  if (family === 4) return ipv4Private(ip);
  if (family === 6) {
    return (
      ip === "::" ||
      ip === "::1" ||
      /^f[cd]/.test(ip) || // unique local fc00::/7
      /^fe[89ab]/.test(ip) || // link-local fe80::/10
      /^ff/.test(ip) // multicast
    );
  }
  return false;
}

/**
 * @param {string} rawUrl Already-validated http(s) URL
 * @param {string} [label] Used in error messages
 * @returns {Promise<string>} the same URL
 * @throws {ValidationError}
 */
export async function assertPublicUrl(rawUrl, label = "URL") {
  if (process.env.ALLOW_PRIVATE_TARGETS === "true") return rawUrl;

  let host;
  try {
    host = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    throw new ValidationError(`${label} is invalid`);
  }
  const blocked = new ValidationError(
    `${label} must point to a public host (private, loopback and link-local addresses are blocked)`,
  );

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw blocked;
  }
  if (net.isIP(host.replace(/^\[|\]$/g, ""))) {
    if (isPrivateAddress(host)) throw blocked;
    return rawUrl;
  }

  let records;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new ValidationError(`${label} host could not be resolved`);
  }
  if (!records.length || records.some((r) => isPrivateAddress(r.address))) {
    throw blocked;
  }
  return rawUrl;
}
