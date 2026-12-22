import { describe, expect, it } from "vitest";
import { filterValidModels, validateModelConfig } from "@/config/modelSchema";

const validRaw = {
  id: "custom-model-v1",
  name: "Custom Model",
  provider: "openai",
  mediaType: "image",
  modes: ["text-to-image"],
  endpoint: "/images/generations",
  async: false,
  params: [
    {
      key: "size",
      label: "尺寸",
      type: "select",
      options: [{ value: "1024x1024", label: "1:1" }],
      defaultValue: "1024x1024",
    },
  ],
};

describe("validateModelConfig — untrusted custom model validation", () => {
  it("accepts a valid entry and normalizes defaults", () => {
    const r = validateModelConfig(validRaw);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.id).toBe("custom-model-v1");
      expect(r.value.async).toBe(false);
      expect(r.value.params[0]?.key).toBe("size");
    }
  });

  it("defaults async to true for video and empty endpoint when omitted", () => {
    const r = validateModelConfig({
      ...validRaw,
      mediaType: "video",
      async: undefined,
      endpoint: undefined,
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.async).toBe(true);
      expect(r.value.endpoint).toBe("");
    }
  });

  it("strips unknown fields (whitelist, never spreads untrusted input)", () => {
    const r = validateModelConfig({ ...validRaw, evil: "payload", __proto__: { x: 1 } });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect("evil" in r.value).toBe(false);
    }
  });

  it("rejects invalid ids, providers, media types and modes with readable errors", () => {
    for (const patch of [
      { id: "../evil" },
      { id: "" },
      { name: "" },
      { provider: "evil-provider" },
      { mediaType: "audio" },
      { modes: [] },
      { modes: ["not-a-mode"] },
      { params: "nope" },
    ]) {
      const r = validateModelConfig({ ...validRaw, ...patch });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.length).toBeGreaterThan(0);
    }
    expect(validateModelConfig(null).ok).toBe(false);
    expect(validateModelConfig("str").ok).toBe(false);
  });

  it("rejects duplicate or malformed param keys", () => {
    const dup = validateModelConfig({
      ...validRaw,
      params: [
        { key: "size", label: "A", type: "text" },
        { key: "size", label: "B", type: "text" },
      ],
    });
    expect(dup.ok).toBe(false);

    const badKey = validateModelConfig({
      ...validRaw,
      params: [{ key: "a b!", label: "A", type: "text" }],
    });
    expect(badKey.ok).toBe(false);

    const badType = validateModelConfig({
      ...validRaw,
      params: [{ key: "ok", label: "A", type: "eval" }],
    });
    expect(badType.ok).toBe(false);
  });
});

describe("filterValidModels", () => {
  it("keeps valid entries and drops invalid ones", () => {
    const out = filterValidModels([
      validRaw,
      { id: "../evil" },
      null,
      { ...validRaw, id: "second" },
    ]);
    expect(out.map((m) => m.id)).toEqual(["custom-model-v1", "second"]);
  });

  it("returns [] for non-array input", () => {
    expect(filterValidModels({})).toEqual([]);
    expect(filterValidModels(null)).toEqual([]);
  });
});
