import { expect, test, type Page } from "@playwright/test";
import { choose, saved, signIn, signOut, signUp } from "./helpers";

const faces = (page: Page) => page.getByRole("group", { name: "How are you today?" });
const face = (page: Page, name: string) => faces(page).getByRole("button", { name, exact: true });

test.describe("mood check-in (one tap)", () => {
  test("is on Today for everyone, even with an empty plan; one tap saves it to the account", async ({ page }) => {
    const email = await signUp(page);
    await expect(faces(page).getByRole("button")).toHaveCount(5);
    await face(page, "Good").click();
    await expect(face(page, "Good")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("status").filter({ hasText: "Thank you for checking in." })).toBeVisible();
    await saved(page);
    // another device (fresh browser storage) sees it
    await signOut(page);
    await signIn(page, email);
    await expect(face(page, "Good")).toHaveAttribute("aria-pressed", "true");
  });

  test("a second tap changes today's answer (one check-in a day, not two)", async ({ page }) => {
    await signUp(page);
    await face(page, "Low").click();
    await face(page, "Okay").click();
    await expect(face(page, "Low")).toHaveAttribute("aria-pressed", "false");
    await expect(face(page, "Okay")).toHaveAttribute("aria-pressed", "true");
    await saved(page);
    await page.reload();
    await expect(face(page, "Okay")).toHaveAttribute("aria-pressed", "true");
    const stored = await page.evaluate(() => localStorage.getItem("swa.logs") ?? "");
    expect(stored.match(/"activityId":"mood"/g)?.length).toBe(1);
  });

  test("works offline and is saved when back online", async ({ page, context }) => {
    await signUp(page);
    await context.setOffline(true);
    await face(page, "Very low").click();
    await expect(face(page, "Very low")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("server-status")).not.toHaveAttribute("data-state", "up");
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await saved(page);
  });

  test("is not offered in the chooser (it is already on Today)", async ({ page }) => {
    await signUp(page);
    await page.getByRole("button", { name: "Choose activities" }).click();
    await expect(page.getByRole("button", { name: "Add How are you today?" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add How was today?", exact: true })).toBeVisible(); // the evening reflection is still there
  });

  test("Your week shows the face for each day and how many days you checked in", async ({ page }) => {
    await signUp(page);
    await choose(page, "Water");
    await page.getByRole("button", { name: "Your week" }).click();
    await expect(page.getByTestId("week-mood")).toHaveText("Tap a face on Today to see it here.");
    await page.getByRole("button", { name: "Back" }).first().click();
    await face(page, "Very good").click();
    await page.getByRole("button", { name: "Your week" }).click();
    await expect(page.getByTestId("week-mood")).toHaveText("You checked in on 1 day.");
    await expect(page.getByRole("list", { name: "How you felt" }).getByRole("listitem").last()).toHaveAccessibleName("Today: Very good");
    await expect(page.getByText("What you came back to")).toHaveCount(0); // only water... and water has no entries yet
  });

  test("another person on the same browser does not see the previous person's face", async ({ page }) => {
    await signUp(page, undefined, "Anu");
    await face(page, "Low").click();
    await saved(page);
    await signOut(page);
    await signUp(page, undefined, "Biju");
    for (const n of ["Very low", "Low", "Okay", "Good", "Very good"]) await expect(face(page, n)).toHaveAttribute("aria-pressed", "false");
  });
});

test.describe("sleep log as taps", () => {
  test("wake-ups and dreams are one tap each; the choice is kept and shown again", async ({ page }) => {
    await signUp(page);
    await choose(page, "Last night's sleep");
    await page.getByRole("button", { name: "Open Last night's sleep" }).click();
    await page.getByLabel("Went to bed").fill("23:00");
    await page.getByLabel("Woke up", { exact: true }).fill("06:30");
    await page.getByRole("group", { name: /Woke up in the night/ }).getByRole("button", { name: "Twice" }).click();
    await page.getByRole("group", { name: /Any dreams/ }).getByRole("button", { name: "No", exact: true }).click();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".tile", { hasText: "Last night's sleep" })).toContainText("About 7 h 30 min of sleep");
    await page.getByRole("button", { name: "Open Last night's sleep" }).click();
    await expect(page.getByRole("button", { name: "Twice" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "No", exact: true })).toHaveAttribute("aria-pressed", "true");
    // tapping a chosen chip again clears it (all optional)
    await page.getByRole("button", { name: "Twice" }).click();
    await expect(page.getByRole("button", { name: "Twice" })).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".tile", { hasText: "Last night's sleep" })).toContainText("About 7 h 30 min of sleep");
  });
});

test.describe("welcome back after a gap", () => {
  test("a brand-new account sees the usual line", async ({ page }) => {
    await signUp(page);
    await expect(page.getByTestId("today-lead")).toHaveText("Pick one small thing. That is enough for now.");
  });

  test("after 5 quiet days Today says 'Welcome back', never 'you missed'; one tap brings the usual line back", async ({ page }) => {
    const email = await signUp(page);
    await signOut(page);
    await page.clock.install({ time: new Date(Date.now() + 5 * 86_400_000) });
    await page.reload();
    await signIn(page, email);
    await expect(page.getByTestId("today-lead")).toHaveText("Welcome back. Let's start again, gently. One small thing is enough.");
    await expect(page.locator("body")).not.toContainText(/missed|streak|days without/i);
    await face(page, "Okay").click();
    await expect(page.getByTestId("today-lead")).toHaveText("Pick one small thing. That is enough for now.");
  });
});
