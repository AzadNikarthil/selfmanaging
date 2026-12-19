import { describe, expect, it } from "vitest";
import { color, dayTint, partOfDay, touch } from "../src/index";

/** WCAG 2.x contrast ratio between two #RRGGBB colours. */
function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe("colour contrast (WCAG AA, 4.5:1 for body text)", () => {
  it.each([
    ["ink on mist", color.ink, color.mist],
    ["ink on paper", color.ink, color.paper],
    ["muted on mist", color.muted, color.mist],
    ["muted on paper", color.muted, color.paper],
    ["kayal on mist", color.kayal, color.mist],
    ["kayal on paper", color.kayal, color.paper],
    ["white on kayal (buttons)", "#FFFFFF", color.kayal],
    ["done text on the done tile", color.leafText, color.doneBg],
    ["ink on the celebration tint", color.ink, "#FBF3E2"],
  ])("%s", (_n, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(dayTint))("greeting band text on %s tint", (_p, t) => {
    expect(contrast(t.fg, t.bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("calm palette", () => {
  it("has no red: no colour's hue sits in the red range with real saturation", () => {
    const all = [...Object.values(color), ...Object.values(dayTint).flatMap((t) => [t.bg, t.fg])];
    for (const hex of all) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const redDominant = r === max && r - Math.max(g, b) > 60;
      expect(redDominant && sat > 0.5, hex).toBe(false);
    }
  });

  it("touch targets are at least 56", () => {
    expect(touch).toBeGreaterThanOrEqual(56);
  });
});

describe("partOfDay", () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 19, h, m);
  it.each([
    [0, "night"], [4, "night"], [5, "morning"], [11, "morning"], [12, "day"],
    [16, "day"], [17, "evening"], [20, "evening"], [21, "night"], [23, "night"],
  ] as const)("%i:00 → %s", (h, p) => {
    expect(partOfDay(at(h))).toBe(p);
  });
  it("switches exactly on the hour", () => {
    expect(partOfDay(at(4, 59))).toBe("night");
    expect(partOfDay(at(11, 59))).toBe("morning");
  });
});
