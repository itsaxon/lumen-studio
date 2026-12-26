import { describe, expect, it } from "vitest";
import {
  formatAspectRatioLabel,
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
    expect(formatModelDisplayName("gpt-image-2.6-flare")).toBe("GPT IMAGE 2.6 FLARE");
    expect(formatShortModelBadge("gpt-image-2.6-sunburst")).toBe("GPT IMAGE 2.6");
    expect(formatShortModelBadge("gpt-image-2.6-flare")).toBe("GPT IMAGE 2.6");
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

  it("formats image and video dimensions into clean aspect ratio badges", () => {
    expect(formatAspectRatioLabel(864, 1536)).toBe("9:16");
    expect(formatAspectRatioLabel(1440, 2560)).toBe("9:16");
    expect(formatAspectRatioLabel(1536, 2720)).toBe("9:16");
    expect(formatAspectRatioLabel(1024, 1024)).toBe("1:1");
    expect(formatAspectRatioLabel(1024, 1536)).toBe("2:3");
    expect(formatAspectRatioLabel(2304, 1728)).toBe("4:3");
    expect(formatAspectRatioLabel(2560, 1440)).toBe("16:9");
    expect(formatAspectRatioLabel(undefined, undefined, { aspect_ratio: "3:4" })).toBe("3:4");
    expect(formatAspectRatioLabel(undefined, undefined, { size: "864x1536" })).toBe("9:16");
    expect(formatAspectRatioLabel(undefined, undefined, {})).toBeNull();
  });
});
