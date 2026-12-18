import { expect, test } from "@playwright/test";
import { choose, signUp } from "./helpers";

test("Today screen talks to the server and logs water", async ({ page }) => {
  await signUp(page);
  await choose(page, "Water");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "up");

  const water = page.locator(".tile", { hasText: "Water" });
  const add = water.getByRole("button", { name: /add one glass/i });
  await add.click();
  await add.click();
  await expect(water.getByLabel("2 of 8")).toBeVisible();
  await expect(page.getByRole("link", { name: "call 14416" })).toHaveAttribute("href", "tel:14416");
});

test("shows offline message when the API is down", async ({ page }) => {
  await signUp(page);
  await page.route("**/api/v1/healthz", (r) => r.fulfill({ status: 503, json: { status: "degraded", db: "down", version: "x" } }));
  await page.reload();
  await expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "down");
});
