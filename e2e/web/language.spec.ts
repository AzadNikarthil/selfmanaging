import { expect, test } from "@playwright/test";
import { signOut, signUp } from "./helpers";

test("Malayalam can be chosen; until it is approved the app explains and shows English", async ({ page }) => {
  await signUp(page);
  await page.getByLabel("മലയാളം").check();
  await expect(page.getByRole("status")).toHaveText("Malayalam is being written. Until it is ready, you will see English.");
  await expect(page.locator("html")).toHaveAttribute("lang", "ml");
  await expect(page.getByRole("button", { name: "Choose activities" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("മലയാളം")).toBeChecked();
  // a device setting, not personal data: it stays after sign-out
  await signOut(page);
  expect(await page.evaluate(() => localStorage.getItem("swa.lang"))).toBe("ml");
  await signUp(page, undefined, "Biju");
  await page.getByLabel("English").check();
  await expect(page.getByRole("status")).toHaveCount(0);
});
