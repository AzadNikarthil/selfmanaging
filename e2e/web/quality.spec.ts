import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addWater, choose, signUp, waterTile } from "./helpers";

/** The screens a user meets, each reached from a fresh account. */
const screens: [string, (p: Page) => Promise<void>][] = [
  ["Choose: goals and how often", async (p) => {
    await signUp(p);
    await p.getByRole("button", { name: "Choose activities" }).click();
    await p.getByRole("button", { name: "Add these: Move more" }).click();
    await expect(p.getByTestId("option-micro_moves").getByLabel("Then again every")).toBeVisible();
  }],
  ["Today (celebration, rest day)", async (p) => {
    await signUp(p);
    await p.getByRole("button", { name: "Choose activities" }).click();
    await p.getByRole("button", { name: "Add these: Feel calmer" }).click();
    await expect(p.getByRole("button", { name: "Added Words for tomorrow", exact: true })).toBeVisible();
    await p.getByRole("button", { name: "Done" }).click();
    await p.getByRole("button", { name: "Open Words for tomorrow" }).click();
    await p.locator("textarea").first().fill("Gently.");
    await p.getByRole("button", { name: "Save" }).click();
    await expect(p.getByTestId("celebration")).toBeVisible();
  }],
  ["Activity: filling in yesterday", async (p) => {
    await signUp(p);
    await p.getByRole("button", { name: "Choose activities" }).click();
    await p.getByRole("button", { name: "Add Last night's sleep", exact: true }).click();
    await p.getByRole("button", { name: "Done" }).click();
    await p.getByRole("button", { name: "Open Last night's sleep" }).click();
    await p.getByRole("group", { name: "When was this?" }).getByRole("button", { name: "Yesterday" }).click();
  }],
  ["Welcome", async (p) => { await p.goto("/"); await expect(p.getByRole("heading", { name: "A small space for you" })).toBeVisible(); }],
  ["Today (empty)", async (p) => { await signUp(p); }],
  ["Today (with plan)", async (p) => { await signUp(p); await choose(p, "Water", "How was today?", "My space"); }],
  ["Choose activities", async (p) => {
    await signUp(p);
    await p.getByRole("button", { name: "Choose activities" }).click();
    await p.getByRole("button", { name: "Add Water", exact: true }).click();
    await expect(p.getByRole("button", { name: "Added Water", exact: true })).toBeVisible();
  }],
  ["Activity form (sleep log)", async (p) => {
    await signUp(p); await choose(p, "Last night's sleep");
    await p.getByRole("button", { name: "Open Last night's sleep" }).click();
    await expect(p.getByLabel("Went to bed")).toBeVisible();
  }],
  ["Activity form (checklist + list)", async (p) => {
    await signUp(p); await choose(p, "Things that bring joy");
    await p.getByRole("button", { name: "Open Things that bring joy" }).click();
    await p.getByRole("button", { name: "Add another" }).click();
  }],
  ["Your week", async (p) => {
    await signUp(p); await choose(p, "Water");
    await p.getByRole("button", { name: "Your week" }).click();
    await expect(p.getByRole("heading", { name: "Your week" })).toBeVisible();
  }],
  ["Your month", async (p) => {
    await signUp(p); await choose(p, "Water");
    await addWater(p, 1);
    await p.getByRole("button", { name: "Your week" }).click();
    await p.getByRole("button", { name: "See your month" }).click();
    await expect(p.getByTestId("day-detail")).toContainText("1 glass");
  }],
  ["Safety net", async (p) => {
    await p.goto("/");
    await p.getByRole("button", { name: "More help" }).click();
    await expect(p.getByRole("dialog", { name: "Safety net" })).toBeVisible();
  }],
  ["Today (mood chosen)", async (p) => {
    await signUp(p);
    await p.getByRole("group", { name: "How are you today?" }).getByRole("button", { name: "Good", exact: true }).click();
  }],
  ["Grounding (5-4-3-2-1)", async (p) => {
    await p.goto("/");
    await p.getByRole("button", { name: "More help" }).click();
    await p.getByRole("button", { name: "Try 5-4-3-2-1 grounding" }).click();
    await expect(p.getByTestId("grounding-step")).toBeVisible();
  }],
  ["Forgot password", async (p) => {
    await p.goto("/");
    await p.getByRole("tab", { name: "Sign in" }).click();
    await p.getByRole("button", { name: "Forgot password?" }).click();
    await expect(p.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  }],
  ["Your account", async (p) => {
    await signUp(p);
    await p.getByRole("button", { name: "Your account" }).click();
    await p.getByRole("button", { name: "Delete my account" }).click();
    await expect(p.getByLabel("Type your password to confirm")).toBeVisible();
  }],
];

for (const [name, open] of screens) {
  test.describe(name, () => {
    test("has no accessibility violations (WCAG 2.1 A/AA)", async ({ page }) => {
      await open(page);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });

    test("keeps the helpline in reach", async ({ page }) => {
      await open(page);
      await expect(page.getByRole("link", { name: "call 14416" }).first()).toHaveAttribute("href", "tel:14416");
    });

    test("uses no red and no guilt or alarm words", async ({ page }) => {
      await open(page);
      const reds = await page.evaluate(() => {
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>("body *")) {
          const cs = getComputedStyle(el);
          for (const c of [cs.color, cs.backgroundColor, cs.borderTopColor]) {
            const m = c.match(/rgba?\((\d+), (\d+), (\d+)/);
            if (!m) continue;
            const [r, g, b] = m.slice(1).map(Number);
            if (r - Math.max(g, b) > 60 && r > 150) out.push(`${el.tagName}.${el.className}: ${c}`);
          }
        }
        return out;
      });
      expect(reds).toEqual([]);
      const text = await page.locator("body").innerText();
      expect(text).not.toMatch(/\b(you must|you should|failed|missed|lazy|streak broken|error|warning)\b/i);
    });

    test("reflows at 320 px wide without sideways scrolling", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await open(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test("touch targets are at least 44 px", async ({ page }) => {
      await open(page);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("button, a, input, [role=tab]")]
          // a checkbox inside a full-width label row is tapped through its label
          .filter((el) => el.offsetParent !== null && !el.closest("p, li") && !(el.matches("input[type=checkbox], input[type=radio]") && el.closest("label")))
          .map((el) => ({ el: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? el.tagName, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.width < 44 || r.height < 44)
          .map(({ el, r }) => `${el} ${Math.round(r.width)}x${Math.round(r.height)}`));
      expect(small).toEqual([]);
    });
  });
}

test("can be used with the keyboard alone", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Choose activities" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add Water", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Added Water", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).focus();
  await page.keyboard.press("Enter");
  // Tab order reaches the add button
  await page.getByRole("heading", { level: 1 }).click();
  for (let i = 0; i < 10 && !(await waterTile(page).getByRole("button", { name: /add one glass/i }).evaluate((el) => el === document.activeElement)); i++)
    await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(waterTile(page).getByLabel("1 of 8")).toBeVisible();
});
