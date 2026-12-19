import { expect, test } from "@playwright/test";
import { addWater, choose, saved, signIn, signUp, waterTile } from "./helpers";

test("entries made on one device show on another", async ({ browser }) => {
  const phone = await browser.newContext();
  const laptop = await browser.newContext();
  const a = await phone.newPage();
  const b = await laptop.newPage();

  const email = await signUp(a);
  await choose(a, "Water");
  await addWater(a, 2);
  await saved(a);

  await b.goto("/");
  await signIn(b, email);
  await expect(waterTile(b).getByLabel("2 of 8")).toBeVisible();
  await addWater(b);
  await saved(b);

  await a.reload();
  await expect(waterTile(a).getByLabel("3 of 8")).toBeVisible();
  await phone.close();
  await laptop.close();
});

test("with the server unreachable, Today still shows the chosen activities and today's count", async ({ page }) => {
  await signUp(page);
  await choose(page, "Water", "How was today?");
  await addWater(page);
  await saved(page);

  await page.route("**/api/v1/**", (r) => r.abort());
  await page.reload();
  await expect(waterTile(page).getByLabel("1 of 8")).toBeVisible();
  await expect(page.locator(".tile", { hasText: "How was today?" })).toBeVisible();
  await expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "down");
});

test("taking one away while offline is saved when back online", async ({ page, context }) => {
  await signUp(page);
  await choose(page, "Water");
  await addWater(page, 2);
  await saved(page);

  await context.setOffline(true);
  await waterTile(page).getByRole("button", { name: /take one glass away/i }).click();
  await expect(waterTile(page).getByLabel("1 of 8")).toBeVisible();
  await expect(page.getByTestId("server-status")).toContainText("1 entry is kept here");
  await context.setOffline(false);
  await saved(page);

  await page.evaluate(() => localStorage.removeItem("swa.logs"));
  await page.reload();
  await expect(waterTile(page).getByLabel("1 of 8")).toBeVisible();
});

test("an entry the server can never accept does not block the others", async ({ page }) => {
  await signUp(page);
  await choose(page, "Water");
  await saved(page);
  // an entry for an activity that no longer exists sits in the queue (e.g. hidden after an update)
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("swa.logs")!);
    const day = new Date().toLocaleDateString("en-CA");
    const bad = { id: crypto.randomUUID(), activityId: "retired_activity", day, at: new Date().toISOString(), value: { n: 1 } };
    s.entries[bad.id] = bad;
    s.adds.push(bad);
    localStorage.setItem("swa.logs", JSON.stringify(s));
  });
  await page.reload();
  await addWater(page);
  await saved(page); // queue drained: the bad one dropped, water saved
  await page.evaluate(() => localStorage.removeItem("swa.logs"));
  await page.reload();
  await expect(waterTile(page).getByLabel("1 of 8")).toBeVisible();
});
