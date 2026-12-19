import { expect, test } from "@playwright/test";
import { choose, signUp } from "./helpers";

test("the safety net opens from the Welcome screen, with helplines and 112", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "More help" }).click();
  const dialog = page.getByRole("dialog", { name: "Safety net" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "call 14416" })).toHaveAttribute("href", "tel:14416");
  await expect(dialog.getByRole("link", { name: "112" })).toHaveAttribute("href", "tel:112");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("the safety net works with no connection, from Today and from an activity", async ({ page }) => {
  await signUp(page);
  await choose(page, "My space");
  await page.route("**/api/v1/**", (r) => r.abort());
  await page.getByRole("button", { name: "More help" }).click();
  await expect(page.getByRole("dialog", { name: "Safety net" }).getByText("Tele-MANAS")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Open My space" }).click();
  await page.getByRole("button", { name: "More help" }).click();
  await expect(page.getByRole("dialog", { name: "Safety net" })).toBeVisible();
});
