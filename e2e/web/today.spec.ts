import { expect, test } from "@playwright/test";
import { choose, signUp } from "./helpers";

test("logs water to the account; the count survives a reload; one can be taken away", async ({ page }) => {
  await signUp(page);
  await choose(page, "Water");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const water = page.locator(".tile", { hasText: "Water" });
  const add = water.getByRole("button", { name: /add one glass/i });
  await add.click();
  await add.click();
  await add.click();
  await expect(water.getByLabel("3 of 8")).toBeVisible();
  await water.getByRole("button", { name: /take one glass away/i }).click();
  await expect(water.getByLabel("2 of 8")).toBeVisible();
  await expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "up");

  // from the server, not the local copy
  await page.evaluate(() => localStorage.removeItem("swa.logs"));
  await page.reload();
  await expect(water.getByLabel("2 of 8")).toBeVisible();
  await expect(page.getByRole("link", { name: "call 14416" })).toHaveAttribute("href", "tel:14416");
});

test("an entry made offline is kept and saved when the connection returns", async ({ page, context }) => {
  await signUp(page);
  await choose(page, "Water");
  await expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "up");
  const water = page.locator(".tile", { hasText: "Water" });

  await context.setOffline(true);
  await water.getByRole("button", { name: /add one glass/i }).click();
  await expect(water.getByLabel("1 of 8")).toBeVisible();
  await expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "down");
  await expect(page.getByTestId("server-status")).toContainText("1 entry is kept here");

  await context.setOffline(false); // fires "online" → sync
  await expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "up");
  await page.evaluate(() => localStorage.removeItem("swa.logs"));
  await page.reload();
  await expect(water.getByLabel("1 of 8")).toBeVisible();
});
