import { expect, test } from "@playwright/test";
import { choose, signUp } from "./helpers";

test("a new user chooses activities with a reminder; the plan is saved to the account", async ({ page }) => {
  await signUp(page);
  await expect(page.getByText("Nothing chosen yet")).toBeVisible();

  await page.getByRole("button", { name: "Choose activities" }).click();
  await expect(page.getByRole("heading", { name: "Your day, your choice" })).toBeVisible();
  // not yet usable: shown, but cannot be added; hidden ones are not shown at all
  await expect(page.getByTestId("option-safety_net")).toContainText("Coming soon");
  await expect(page.getByRole("button", { name: "Add Safety net" })).toHaveCount(0);
  await expect(page.getByTestId("option-thermometer")).toHaveCount(0);

  await page.getByRole("button", { name: "Add Water", exact: true }).click();
  await page.getByRole("button", { name: "Add How was today?" }).click();
  const time = page.getByTestId("option-water").getByLabel(/remind me at/i);
  await time.fill("09:30");
  const saved = page.waitForResponse((r) => r.url().includes("/me/plan/activities/water") && r.request().method() === "PUT");
  await time.blur();
  expect((await saved).ok()).toBe(true);
  await page.getByRole("button", { name: "Done" }).click();

  await expect(page.locator(".tile", { hasText: "Water" })).toBeVisible();
  await expect(page.locator(".tile", { hasText: "How was today?" })).toBeVisible();

  // survives a reload (comes from the server, not the page)
  await page.reload();
  await expect(page.locator(".tile", { hasText: "How was today?" })).toBeVisible();
  await page.getByRole("button", { name: "Change my activities" }).click();
  await expect(page.getByTestId("option-water").getByLabel(/remind me at/i)).toHaveValue("09:30");

  await page.getByRole("button", { name: "Remove How was today?" }).click();
  await expect(page.getByRole("button", { name: "Add How was today?" })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".tile", { hasText: "How was today?" })).toHaveCount(0);
});

test("says so calmly when a change cannot be saved", async ({ page }) => {
  await signUp(page);
  await page.route("**/api/v1/me/plan/activities/**", (r) => r.abort());
  await page.getByRole("button", { name: "Choose activities" }).click();
  await page.getByRole("button", { name: "Add Water", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("did not save");
  await expect(page.getByRole("button", { name: "Add Water", exact: true })).toBeVisible();
});
