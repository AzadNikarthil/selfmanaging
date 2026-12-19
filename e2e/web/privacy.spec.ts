import { expect, test } from "@playwright/test";
import { addWater, choose, saved, signIn, signOut, signUp, waterTile } from "./helpers";

test("on a shared browser, the next person sees nothing of the previous person", async ({ page }) => {
  const anu = await signUp(page, undefined, "Anu");
  await choose(page, "Water", "How was today?");
  await addWater(page, 2);
  await saved(page);
  await signOut(page);

  // nothing of Anu's is left in this browser
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.filter((k) => k.startsWith("swa.") && k !== "swa.lang")).toEqual([]); // language is a device setting

  await signUp(page, undefined, "Biju");
  await expect(page.getByText("Nothing chosen yet")).toBeVisible();
  await expect(waterTile(page)).toHaveCount(0);
  await expect(page.locator(".tile", { hasText: "How was today?" })).toHaveCount(0);
  await signOut(page);

  // Anu's data is safe on the server and comes back
  await signIn(page, anu, "Anu");
  await expect(waterTile(page).getByLabel("2 of 8")).toBeVisible();
});

test("an expired access token is renewed quietly; the user stays signed in", async ({ page }) => {
  await signUp(page);
  await choose(page, "Water");
  await addWater(page);
  await saved(page);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("swa.session")!);
    s.accessToken = "expired.or.tampered";
    localStorage.setItem("swa.session", JSON.stringify(s));
  });
  await page.reload();
  await expect(page.getByText("Signed in as Anu")).toBeVisible();
  await expect(waterTile(page).getByLabel("1 of 8")).toBeVisible();
  await saved(page);
});

test("a session that can no longer be renewed returns calmly to the Welcome screen", async ({ page }) => {
  await signUp(page);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("swa.session")!);
    s.accessToken = "expired.or.tampered";
    s.refreshToken = "revoked-refresh-token-0000000000";
    localStorage.setItem("swa.session", JSON.stringify(s));
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "A small space for you" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
