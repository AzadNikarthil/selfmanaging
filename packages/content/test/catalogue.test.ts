import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { activities, catalogue, choosable, privacyNotice, privacyVersion, sections } from "../src/index.ts";

const spec = parse(readFileSync(new URL("../../../openapi.yaml", import.meta.url), "utf8"));
const S = spec.components.schemas;

describe("activity catalogue", () => {
  it("ids are unique and match the API's ActivityId pattern", () => {
    const ids = activities.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const re = new RegExp(S.ActivityId.pattern);
    for (const id of ids) expect(id, id).toMatch(re);
  });

  it("sections, types and parts of day are ones the API knows", () => {
    for (const a of activities) {
      expect(S.Section.enum, a.id).toContain(a.section);
      expect(S.Activity.properties.type.enum, a.id).toContain(a.type);
      expect(a.when.length, a.id).toBeGreaterThan(0);
      for (const w of a.when) expect(S.Activity.properties.when.items.enum, a.id).toContain(w);
    }
    expect(Object.keys(sections).sort()).toEqual([...S.Section.enum].sort());
  });

  it("covers #1–19 from the psychologist's document", () => {
    const nos = new Set(activities.map((a) => a.no));
    for (let n = 1; n <= 19; n++) expect(nos.has(n), `#${n}`).toBe(true);
  });

  it("matches the MVP decisions: #17 placeholder, #18–19 hidden until their text arrives", () => {
    const byNo = (n: number) => activities.filter((a) => a.no === n);
    expect(byNo(17).every((a) => a.status === "placeholder")).toBe(true);
    for (const n of [18, 19]) expect(byNo(n).every((a) => a.status === "hidden"), `#${n}`).toBe(true);
    expect(catalogue.some((a) => a.status === "hidden")).toBe(false);
    expect(catalogue.filter(choosable).length).toBeGreaterThanOrEqual(15);
  });

  it("every type has the settings its screen needs", () => {
    for (const a of activities) {
      if (a.type === "counter") {
        expect(Number.isInteger(a.config?.goal) && (a.config!.goal as number) > 0, a.id).toBe(true);
        expect(typeof a.config?.unit, a.id).toBe("string");
      }
      if (a.type === "checklist")
        expect(Array.isArray(a.config?.items) || a.config?.userItems === true, a.id).toBe(true);
    }
  });

  it("has English text everywhere; Malayalam stays empty until it is approved", () => {
    for (const a of activities) {
      expect(a.title.en.trim(), a.id).not.toBe("");
      expect(a.hint.en.trim(), a.id).not.toBe("");
      expect(a.title.ml, a.id).toBeNull();
    }
  });

  it("uses calm words: no guilt or alarm language in titles and hints", () => {
    const harsh = /\b(must|should|failed?|missed|lazy|bad|wrong|warning|streak)\b/i;
    for (const a of activities) {
      expect(a.title.en, a.id).not.toMatch(harsh);
      expect(a.hint.en, a.id).not.toMatch(harsh);
    }
  });
});

describe("privacy notice", () => {
  it("has a version and readable points", () => {
    expect(privacyVersion).toMatch(/^\d+\.\d+$/);
    expect(privacyNotice.points.length).toBeGreaterThan(2);
    for (const p of privacyNotice.points) expect(p.trim()).not.toBe("");
  });
});
