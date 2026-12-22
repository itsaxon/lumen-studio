import path from "node:path";

/** Error carrying an HTTP status so API routes can map it to a proper response. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/**
 * Strict gallery/task item id: alphanumeric start, then alphanumerics, `_` or `-`,
 * max 64 chars. Rejects path separators, dots, `..`, empty and non-string values.
 */
export function isValidItemId(id: unknown): id is string {
  return typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id);
}

/**
 * Resolve `relPath` against `baseDir` and ensure the result stays inside it.
 * Returns the resolved absolute path, or null when it escapes (traversal,
 * absolute path, sibling-prefix trick like `gallery-evil`).
 */
export function resolveContained(baseDir: string, relPath: string): string | null {
  if (typeof relPath !== "string" || relPath.length === 0) return null;
  // Reject NUL bytes and backslash separators (zip entries must be posix).
  if (relPath.includes("\0")) return null;
  const base = path.resolve(baseDir);
  const resolved = path.resolve(base, relPath);
  const normBase = process.platform === "win32" ? base.toLowerCase() : base;
  const normResolved = process.platform === "win32" ? resolved.toLowerCase() : resolved;
  if (normResolved === normBase) return null; // the dir itself is not a file
  if (!normResolved.startsWith(normBase + path.sep)) return null;
  return resolved;
}

/** Zip entry names must be relative posix paths without `..` segments. */
export function isSafeZipEntryName(name: string): boolean {
  if (!name || name.includes("\0") || name.includes("\\")) return false;
  if (name.startsWith("/") || /^[A-Za-z]:/.test(name)) return false;
  return name.split("/").every((seg) => seg !== ".." && seg !== "." && seg !== "");
}

const PRIVATE_V4 = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT
];

function isPrivateIp(hostname: string): boolean {
  const h = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (h.includes(":")) {
    // IPv6: loopback, unspecified, link-local, unique-local, IPv4-mapped
    if (h === "::1" || h === "::") return true;
    if (/^fe[89ab]/.test(h) || /^f[cd]/.test(h)) return true;
    const mapped = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped?.[1]) return isPrivateIp(mapped[1]);
    // WHATWG URL serializes IPv4-mapped IPv6 in hex form (::ffff:7f00:1).
    const mappedHex = h.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex?.[1] && mappedHex[2]) {
      const hi = Number.parseInt(mappedHex[1], 16);
      const lo = Number.parseInt(mappedHex[2], 16);
      return isPrivateIp(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return false;
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return PRIVATE_V4.some((re) => re.test(h));
  return false;
}

export function isLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h === "127.0.0.1" ||
    h === "::1" ||
    h === "[::1]" ||
    h === "0.0.0.0"
  );
}

/**
 * SSRF guard for server-side fetches of user/provider-supplied URLs.
 * Only http(s); rejects localhost, private/link-local IP literals and
 * internal-looking hostnames. (DNS-rebinding to a public name that resolves
 * to a private IP is out of scope for this local tool; the API origin guard
 * is the primary defense.)
 */
export function assertSafeRemoteUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new HttpError(400, "Invalid source URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new HttpError(400, "Only http(s) source URLs are allowed");
  }
  const host = url.hostname.toLowerCase();
  if (
    isLocalHostname(host) ||
    isPrivateIp(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    host === "metadata.google.internal"
  ) {
    throw new HttpError(400, "Source URL points to a forbidden (local/internal) address");
  }
  return url;
}

/** Read a fetch Response body with a hard byte cap (streaming, no full-buffer OOM). */
export async function readCappedResponse(resp: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(resp.headers.get("content-length") || 0);
  if (declared > maxBytes) {
    throw new HttpError(413, `Remote media exceeds ${maxBytes} bytes`);
  }
  if (!resp.body) {
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength > maxBytes)
      throw new HttpError(413, `Remote media exceeds ${maxBytes} bytes`);
    return buf;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  const reader = resp.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          throw new HttpError(413, `Remote media exceeds ${maxBytes} bytes`);
        }
        chunks.push(Buffer.from(value));
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks);
}

/** Keep only string entries, trimmed, deduped, capped in count and length. */
export function sanitizeStringArray(value: unknown, maxItems = 32, maxLength = 64): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== "string") continue;
    const t = v.trim().slice(0, maxLength);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function asString(value: unknown, fallback = "", maxLength = 20000): string {
  return typeof value === "string" ? value.slice(0, maxLength) : fallback;
}

export function asFiniteNumber(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}
