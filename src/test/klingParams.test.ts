import { describe, expect, it } from "vitest";
import { BUILTIN_MODELS, getDefaultParams } from "@/config/models";

const KLING_IMAGE_IDS = [
  "kling/kling-v4-image-generation",
  "kling/kling-v3-omni-image-generation",
  "kling/kling-v3-image-generation",
];

describe("Bailian Kling image parameter schema", () => {
  for (const id of KLING_IMAGE_IDS) {
    it(`${id} defaults to 2K 9:16 with uppercase-only option labels and no watermark field`, () => {
      const model = BUILTIN_MODELS.find((m) => m.id === id)!;
      expect(model).toBeDefined();

      const defaults = getDefaultParams(model);
      expect(defaults.resolution).toBe("2k");
      expect(defaults.aspect_ratio).toBe("9:16");
      expect(model.params.some((field) => field.key === "watermark")).toBe(false);

      for (const field of model.params) {
        for (const option of field.options ?? []) {
          expect(option.label).toMatch(/^[0-9A-Z:./-]+$/);
        }
      }
    });
  }
});
