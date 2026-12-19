import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { PASSWORD, choose, newEmail, resetCode, signIn, signUp, waterTile, addWater, saved } from "./helpers";

const NEW = "new-river-77";
async function openReset(page: import("@playwright/test").Page, email: string) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
}

test.describe("forgot password", () => {
  test("email → code → new password → sign in with it; the old one no longer works", async ({ page, browser }) => {
    const email = await signUp(page);
    await choose(page, "Water");
    await addWater(page); await saved(page);
    // another device stays signed in until the reset
    const other = await browser.newPage();
    await other.goto("/");
    await signIn(other, email);

    await page.getByRole("button", { name: "Sign out" }).click();
    await openReset(page, email);
    await expect(page.getByLabel("Email")).toHaveValue(email); // carried over from sign-in
    await page.getByRole("button", { name: "Send the code" }).click();
    await expect(page.getByText(/a code is on its way/)).toBeVisible();
    await page.getByLabel("6-digit code").fill(await resetCode(email));
    await page.getByLabel("New password").fill(NEW);
    await page.getByRole("button", { name: "Set new password" }).click();

    await expect(page.getByRole("status")).toHaveText("Password changed. Sign in with the new one.");
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).last().click();
    await expect(page.getByRole("alert")).toHaveText("That email and password do not match.");
    await page.getByLabel("Password", { exact: true }).fill(NEW);
    await page.getByRole("button", { name: "Sign in" }).last().click();
    await expect(page.getByText("Signed in as Anu")).toBeVisible();
    await expect(waterTile(page).getByRole("img")).toHaveAccessibleName("1 of 8"); // data is still there

    // the other device was signed out by the reset (its next refresh fails)
    await other.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("swa.session")!); s.accessToken = "expired"; localStorage.setItem("swa.session", JSON.stringify(s));
    });
    await other.reload();
    await expect(other.getByRole("heading", { name: "A small space for you" })).toBeVisible();
    await other.close();
  });

  test("a wrong code is refused calmly and nothing changes", async ({ page }) => {
    const email = await signUp(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await openReset(page, email);
    await page.getByRole("button", { name: "Send the code" }).click();
    const code = await resetCode(email);
    await page.getByLabel("6-digit code").fill(code === "000000" ? "111111" : "000000");
    await page.getByLabel("New password").fill(NEW);
    await page.getByRole("button", { name: "Set new password" }).click();
    await expect(page.getByRole("alert")).toContainText("That code did not work");
    await page.getByRole("button", { name: "Back to sign in" }).click();
    await signIn(page, email); // old password still works
  });

  test("checks the code and password on the phone before sending", async ({ page }) => {
    await openReset(page, newEmail());
    await page.getByRole("button", { name: "Send the code" }).click();
    await page.getByLabel("6-digit code").fill("12");
    await page.getByRole("button", { name: "Set new password" }).click();
    await expect(page.getByRole("alert")).toHaveText("The code is the 6 numbers in the email.");
    await page.getByLabel("6-digit code").fill("123456");
    await page.getByLabel("New password").fill("short");
    await page.getByRole("button", { name: "Set new password" }).click();
    await expect(page.getByRole("alert")).toHaveText("Please use a password of at least 8 characters.");
  });

  test("an unknown email gets the same answer (does not reveal who has an account)", async ({ page }) => {
    await openReset(page, newEmail());
    await page.getByRole("button", { name: "Send the code" }).click();
    await expect(page.getByText(/If that email has an account, a code is on its way/)).toBeVisible();
  });

  test("offline: a calm message, no crash", async ({ page, context }) => {
    await openReset(page, newEmail());
    await context.setOffline(true);
    await page.getByRole("button", { name: "Send the code" }).click();
    await expect(page.getByRole("alert")).toContainText("Cannot reach the server");
    await context.setOffline(false);
  });
});

test.describe("your account", () => {
  test("download my data: a JSON file with the plan and entries, nothing secret", async ({ page }) => {
    const email = await signUp(page);
    await choose(page, "Water");
    await addWater(page); await saved(page);
    await page.getByRole("button", { name: "Your account" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download my data" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^self-managing-\d{4}-\d{2}-\d{2}\.json$/);
    const text = readFileSync(await file.path(), "utf8");
    const data = JSON.parse(text);
    expect(data.user.email).toBe(email);
    expect(data.plan.map((p: { activityId: string }) => p.activityId)).toEqual(["water"]);
    expect(data.logs).toHaveLength(1);
    expect(text).not.toMatch(/password|accessToken|refreshToken/i);
    await expect(page.getByRole("status")).toHaveText("Your file is ready.");
  });

  test("delete: a wrong password deletes nothing; the right one deletes everything and the email is free again", async ({ page }) => {
    const email = await signUp(page);
    await choose(page, "Water");
    await addWater(page); await saved(page);
    await page.getByRole("button", { name: "Your account" }).click();
    await expect(page.getByText(/cannot be undone/)).toBeVisible();
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.getByLabel("Type your password to confirm").fill("not-my-password");
    await page.getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByRole("alert")).toContainText("nothing was deleted");

    await page.getByLabel("Type your password to confirm").fill(PASSWORD);
    await page.getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByRole("heading", { name: "A small space for you" })).toBeVisible();
    // nothing of the account is left in this browser
    const keys = await page.evaluate(() => Object.keys(localStorage));
    expect(keys.filter((k) => k !== "swa.lang")).toEqual([]);
    // cannot sign in; the same email can start again from nothing
    await page.getByRole("tab", { name: "Sign in" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).last().click();
    await expect(page.getByRole("alert")).toHaveText("That email and password do not match.");
    await signUp(page, email);
    await expect(page.getByText(/Pick one small thing/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Choose activities" })).toBeVisible(); // empty plan
  });

  test("delete while offline: nothing happens, calm message", async ({ page, context }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Your account" }).click();
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.getByLabel("Type your password to confirm").fill(PASSWORD);
    await context.setOffline(true);
    await page.getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByRole("alert")).toContainText("Cannot reach the server");
    await context.setOffline(false);
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByText("Signed in as Anu")).toBeVisible();
  });

  test("Back returns to Today", async ({ page }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Your account" }).click();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByText(/Pick one small thing/)).toBeVisible();
  });
});

test.describe("under 18 and grounding", () => {
  test("the sign-up form tells under-18s where help is", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/Under 18\? This app is for adults for now/)).toContainText("14416");
    await expect(page.getByLabel("I am 18 or older")).toHaveAccessibleDescription(/Under 18/);
  });

  test("5-4-3-2-1 grounding walks through the five senses, signed out and offline", async ({ page, context }) => {
    await page.goto("/");
    await context.setOffline(true);
    await page.getByRole("button", { name: "More help" }).click();
    await page.getByRole("button", { name: "Try 5-4-3-2-1 grounding" }).click();
    const step = page.getByTestId("grounding-step");
    for (const n of [5, 4, 3, 2, 1]) {
      await expect(step).toContainText(`Name ${n}`);
      await page.getByRole("button", { name: "Next" }).click();
    }
    await expect(step).toContainText("Well done");
    await page.getByRole("button", { name: "Start again" }).click();
    await expect(step).toContainText("Name 5");
    await context.setOffline(false);
  });
});
