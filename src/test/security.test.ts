// @vitest-environment node
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  asFiniteNumber,
  asString,
  assertSafeRemoteUrl,
  HttpError,
  isSafeZipEntryName,
  isValidItemId,
  readCappedResponse,
  resolveContained,
  sanitizeStringArray,
} from "../../server/security";

describe("isValidItemId — strict id validation", () => {
  it("accepts alphanumeric ids with _ and - up to 64 chars", () => {
    expect(isValidItemId("img_123")).toBe(true);
    expect(isValidItemId("a")).toBe(true);
    expect(isValidItemId("A1-b_C")).toBe(true);
    expect(isValidItemId("x".repeat(64))).toBe(true);
  });

  it("rejects traversal, separators, dots, empty and non-string values", () => {
    for (const bad of [
      "",
      "../evil",
      "..",
      "a/b",
      "a\\b",
      ".hidden",
      "a.b",
      "a b",
      "a\0b",
      "x".repeat(65),
      "-lead",
      "_lead",
      null,
      undefined,
      123,
      {},
      ["a"],
    ]) {
      expect(isValidItemId(bad)).toBe(false);
    }
  });
});

describe("resolveContained — canonical path containment", () => {
  const base = path.resolve("gallery-root");

  it("keeps normal relative paths inside the base", () => {
    const p = resolveContained(base, "public/2026-12/x.png");
    expect(p).toBe(path.join(base, "public", "2026-12", "x.png"));
  });

  it("rejects traversal, absolute paths, sibling-prefix tricks and the dir itself", () => {
    expect(resolveContained(base, "../evil.png")).toBeNull();
    expect(resolveContained(base, "public/../../evil.png")).toBeNull();
    expect(
      resolveContained(base, path.join(path.dirname(base), "gallery-root-evil", "x")),
    ).toBeNull();
    expect(resolveContained(base, "")).toBeNull();
    expect(resolveContained(base, ".")).toBeNull();
    expect(resolveContained(base, "a\0b")).toBeNull();
    expect(resolveContained(base, 123 as unknown as string)).toBeNull();
  });
});

describe("isSafeZipEntryName — posix relative entries only", () => {
  it("accepts normal nested posix paths", () => {
    expect(isSafeZipEntryName("public/2026-12/x.png")).toBe(true);
    expect(isSafeZipEntryName("items/meta.json")).toBe(true);
  });

  it("rejects traversal, absolute, drive-letter, backslash, NUL and empty segments", () => {
    for (const bad of [
      "",
      "../x",
      "a/../b",
      "/abs/x",
      "C:/x",
      "C:\\x",
      "a\\b",
      "a\0b",
      "a//b",
      "./a",
    ]) {
      expect(isSafeZipEntryName(bad)).toBe(false);
    }
  });
});

describe("assertSafeRemoteUrl — SSRF guard", () => {
  it("allows public http(s) URLs", () => {
    expect(assertSafeRemoteUrl("https://example.com/a.png").hostname).toBe("example.com");
    expect(assertSafeRemoteUrl("http://8.8.8.8/x").hostname).toBe("8.8.8.8");
  });

  it("rejects non-http schemes, loopback, private, link-local and internal hosts", () => {
    for (const bad of [
      "file:///etc/passwd",
      "ftp://example.com/x",
      "not a url",
      "http://localhost/x",
      "http://foo.localhost/x",
      "http://127.0.0.1/x",
      "http://127.1.2.3/x",
      "http://[::1]/x",
      "http://0.0.0.0/x",
      "http://10.0.0.1/x",
      "http://192.168.1.1/x",
      "http://172.16.0.1/x",
      "http://172.31.255.255/x",
      "http://169.254.169.254/latest/meta-data",
      "http://100.64.0.1/x",
      "http://metadata.google.internal/x",
      "http://foo.local/x",
      "http://foo.internal/x",
      "http://foo.lan/x",
      "http://[::ffff:127.0.0.1]/x",
      "http://[fe80::1]/x",
    ]) {
      expect(() => assertSafeRemoteUrl(bad)).toThrow(HttpError);
    }
  });
});

describe("readCappedResponse — hard byte cap", () => {
  it("rejects declared content-length above the cap", async () => {
    const resp = new Response("hello", { headers: { "content-length": "999999" } });
    await expect(readCappedResponse(resp, 100)).rejects.toThrow(HttpError);
  });

  it("rejects streamed bodies that exceed the cap mid-read", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(60));
        controller.enqueue(new Uint8Array(60));
        controller.close();
      },
    });
    const resp = new Response(stream);
    await expect(readCappedResponse(resp, 100)).rejects.toThrow(HttpError);
  });

  it("returns the full buffer within the cap", async () => {
    const resp = new Response("hello world");
    const buf = await readCappedResponse(resp, 100);
    expect(buf.toString("utf-8")).toBe("hello world");
  });
});

describe("input sanitizers", () => {
  it("sanitizeStringArray trims, dedupes, caps count/length and drops non-strings", () => {
    expect(sanitizeStringArray([" a ", "a", "b", 3, null, "c"], 2)).toEqual(["a", "b"]);
    expect(sanitizeStringArray("nope")).toEqual([]);
    expect(sanitizeStringArray(["x".repeat(100)], 32, 10)).toEqual(["x".repeat(10)]);
  });

  it("asString and asFiniteNumber coerce safely", () => {
    expect(asString(42, "fb")).toBe("fb");
    expect(asString("ok")).toBe("ok");
    expect(asString("x".repeat(30), "", 5)).toBe("xxxxx");
    expect(asFiniteNumber("3.5")).toBe(3.5);
    expect(asFiniteNumber(Number.NaN)).toBeUndefined();
    expect(asFiniteNumber("abc")).toBeUndefined();
  });
});
