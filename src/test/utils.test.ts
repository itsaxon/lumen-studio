import { describe, expect, it } from "vitest";
import {
  formatModelDisplayName,
  formatResolutionBadge,
  formatShortModelBadge,
  formatVideoClock,
} from "@/lib/utils";

describe("display formatting utilities", () => {
  it("formats provider model IDs into clean uppercase English names", () => {
    expect(formatModelDisplayName("doubao-seedream-5-5-261028")).toBe("SEEDREAM 5.5");
    expect(formatModelDisplayName("doubao-seedream-5-0-pro-260628")).toBe("SEEDREAM 5.0 PRO");
    expect(formatModelDisplayName("doubao-seedance-2-6-261215")).toBe("SEEDANCE 2.6");
    expect(formatModelDisplayName("wan2.7-image-pro")).toBe("WAN 2.7 PRO");
    expect(formatModelDisplayName("gpt-image-2.6-sunburst")).toBe("GPT IMAGE 2.6 SUNBURST");
    expect(formatShortModelBadge("gpt-image-2.6-sunburst")).toBe("GPT IMAGE 2.6");
    expect(formatModelDisplayName("qwen-image-3.0-pro")).toBe("QWEN IMAGE 3.0 PRO");
    expect(formatModelDisplayName("happywan")).toBe("HAPPYWAN");
  });

  it("formats video duration clocks and resolution labels consistently", () => {
    expect(formatVideoClock(8)).toBe("0:08");
    expect(formatVideoClock(65)).toBe("1:05");
    // Unknown duration must never be faked as a concrete clock value.
    expect(formatVideoClock(undefined)).toBe("—:—");
    expect(formatVideoClock(0)).toBe("—:—");
    expect(formatVideoClock(Number.NaN)).toBe("—:—");
    expect(formatResolutionBadge(3840, 2160)).toBe("4K");
    expect(formatResolutionBadge(1920, 1080)).toBe("1080P");
    expect(formatResolutionBadge(1280, 720, { resolution: "720p" })).toBe("720P");
  });
});
