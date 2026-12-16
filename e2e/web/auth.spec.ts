import { expect, test } from "@playwright/test";
import { PASSWORD, newEmail, signUp } from "./helpers";

test("sign up, sign out, sign back in; session survives a reload", async ({ page }) => {
  const email = await signUp(page);
  await page.reload();
  await expect(page.getByText("Signed in as Anu")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "A small space for you" })).toBeVisible();

  await page.getByRole("tab", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Signed in as Anu")).toBeVisible();
});

test("wrong password gets a calm message", async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("tab", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("not-the-one");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("That email and password do not match.");
});

test("sign-up needs the 18+ and privacy confirmations", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Email").fill(newEmail());
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("alert")).toContainText("18 or older");
  await page.getByText("Your privacy, in plain words").click();
  await expect(page.getByText(/not an emergency service/)).toBeVisible();
});

test("same email twice is refused", async ({ page, context }) => {
  const email = await signUp(page);
  await context.clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("I am 18 or older").check();
  await page.getByLabel("I have read the privacy note").check();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("alert")).toContainText("already exists");
});
