import { expect, test, type Page } from "@playwright/test";
import { choose, saved, signIn, signOut, signUp } from "./helpers";

const toChooser = (page: Page) => page.getByRole("button", { name: /choose activities|change my activities/i }).click();
const goal = (page: Page, id: string) => page.getByTestId(`goal-${id}`);
const option = (page: Page, id: string) => page.getByTestId(`option-${id}`);
const cheer = (page: Page) => page.getByTestId("celebration");
const open = (page: Page, title: string) => page.getByRole("button", { name: `Open ${title}` }).click();
/** Do something that saves the plan and wait until the server has answered. */
const saving = async (page: Page, act: () => Promise<unknown>) => {
  const done = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().includes("/me/plan/activities/"));
  await act();
  await done;
};
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

test.describe("start from a goal (ready plans)", () => {
  test("adds the goal's activities with their reminders, keeps your own choices, and is kept on the account", async ({ page }) => {
    const email = await signUp(page);
    await toChooser(page);
    // own choice first, with its own time
    await page.getByRole("button", { name: "Add Water", exact: true }).click();
    await option(page, "water").getByLabel(/remind me at/i).fill("08:15");
    await option(page, "water").getByLabel(/remind me at/i).blur();
    await expect(option(page, "water").getByLabel("How often")).toBeVisible();
    await goal(page, "care").getByRole("button", { name: "Add these: Look after myself" }).click();
    await expect(goal(page, "care").getByRole("status")).toHaveText("Added to your day. Change anything you like.");
    await expect(goal(page, "care")).toContainText("Already in your day");
    await expect(page.getByRole("button", { name: "Added Meals", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Added Personal care", exact: true })).toBeVisible();
    await expect(option(page, "water").getByLabel(/remind me at/i)).toHaveValue("08:15"); // not overwritten by the plan's 09:00
    await goal(page, "sleep").getByRole("button", { name: "Add these: Sleep better" }).click();
    await expect(option(page, "sleep_hygiene").getByLabel(/remind me at/i)).toHaveValue("21:30");
    await page.getByRole("button", { name: "Done" }).click();
    for (const t of ["Meals", "Personal care", "Getting ready for sleep", "Last night's sleep", "Thanks"]) await expect(page.getByText(t, { exact: true })).toBeVisible();
    // another device
    await signOut(page);
    await signIn(page, email);
    await toChooser(page);
    await expect(goal(page, "sleep")).toContainText("Already in your day");
    await expect(option(page, "water").getByLabel(/remind me at/i)).toHaveValue("08:15");
  });

  test("a goal with repeats and every-other-day sets them up", async ({ page }) => {
    await signUp(page);
    await toChooser(page);
    await expect(goal(page, "move")).toContainText("then every 2 hours until 18:00");
    await goal(page, "move").getByRole("button", { name: "Add these: Move more" }).click();
    await expect(goal(page, "move").getByRole("status")).toBeVisible();
    await expect(option(page, "exercise").getByLabel("How often")).toHaveValue("2");
    await expect(option(page, "micro_moves").getByLabel("Then again every")).toHaveValue("2");
    await expect(option(page, "micro_moves").getByLabel("until")).toHaveValue("18:00");
  });

  test("offline: says it did not save, adds nothing; works once back online", async ({ page, context }) => {
    await signUp(page);
    await toChooser(page);
    await context.setOffline(true);
    await goal(page, "calm").getByRole("button", { name: "Add these: Feel calmer" }).click();
    await expect(page.getByRole("alert")).toContainText("That did not save");
    await expect(page.getByRole("button", { name: "Added Things that bring joy", exact: true })).toHaveCount(0);
    await context.setOffline(false);
    await goal(page, "calm").getByRole("button", { name: "Add these: Feel calmer" }).click();
    await expect(page.getByRole("button", { name: "Added Things that bring joy", exact: true })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("how often", () => {
  test("every 2 days: due today, a calm rest day tomorrow with the next day named", async ({ page }) => {
    const email = await signUp(page);
    await toChooser(page);
    await page.getByRole("button", { name: "Add Exercise", exact: true }).click();
    await saving(page, () => option(page, "exercise").getByLabel("How often").selectOption("2"));
    await page.reload();
    await toChooser(page);
    await expect(option(page, "exercise").getByLabel("How often")).toHaveValue("2");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("tile-exercise")).toHaveAttribute("data-rest", "false");
    await signOut(page);
    await page.clock.install({ time: new Date(Date.now() + 86_400_000) });
    await page.reload();
    await signIn(page, email);
    const next = WEEKDAY[new Date(Date.now() + 2 * 86_400_000).getDay()];
    await expect(page.getByTestId("tile-exercise")).toHaveAttribute("data-rest", "true");
    await expect(page.getByTestId("tile-exercise")).toContainText(`A rest day for this one. Next: ${next}.`);
    await expect(page.locator("body")).not.toContainText(/missed|overdue|late/i);
    // it can still be done on a rest day
    await open(page, "Exercise");
    await expect(page.getByRole("heading", { name: "Exercise" })).toBeVisible();
  });

  test("repeat every 2 hours until a time; an end before the start is explained, not saved", async ({ page }) => {
    await signUp(page);
    await toChooser(page);
    await page.getByRole("button", { name: "Add Little movements", exact: true }).click();
    const o = option(page, "micro_moves");
    await expect(o.getByText("More reminder options")).toHaveCount(0); // needs a first time
    await o.getByLabel(/remind me at/i).fill("10:00");
    await o.getByLabel(/remind me at/i).blur();
    await o.getByText("More reminder options").click();
    await o.getByLabel("Then again every").selectOption("2");
    await expect(o.getByLabel("until")).toHaveValue("20:00");
    await o.getByLabel("until").fill("09:00");
    await o.getByLabel("until").blur();
    await expect(page.getByRole("alert")).toHaveText("The repeat should end after the first reminder.");
    await o.getByLabel("until").fill("16:00");
    await saving(page, () => o.getByLabel("until").blur());
    await page.reload();
    await toChooser(page);
    await expect(o.getByLabel("Then again every")).toHaveValue("2");
    await expect(o.getByLabel("until")).toHaveValue("16:00");
    // clearing the first time clears the repeat too
    await o.getByLabel(/remind me at/i).fill("");
    await saving(page, () => o.getByLabel(/remind me at/i).blur());
    await expect(o.getByText("More reminder options")).toHaveCount(0);
    await page.reload();
    await toChooser(page);
    await expect(o.getByLabel(/remind me at/i)).toHaveValue("");
    await expect(o.getByLabel("How often")).toHaveValue("1");
  });

  test("changing the time keeps how often", async ({ page }) => {
    await signUp(page);
    await toChooser(page);
    await page.getByRole("button", { name: "Add Exercise", exact: true }).click();
    const o = option(page, "exercise");
    await o.getByLabel("How often").selectOption("7");
    await o.getByLabel(/remind me at/i).fill("07:30");
    await saving(page, () => o.getByLabel(/remind me at/i).blur()); // right after: no wait in between
    await page.reload();
    await toChooser(page);
    await expect(o.getByLabel("How often")).toHaveValue("7");
    await expect(o.getByLabel(/remind me at/i)).toHaveValue("07:30");
  });
});

test.describe("small celebrations", () => {
  test("first one is bigger, then a quiet line, then 'everything planned is done'", async ({ page }) => {
    await signUp(page);
    await choose(page, "How was today?", "Thanks");
    await open(page, "How was today?");
    await page.getByLabel("Today in one word").fill("Calm");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(cheer(page)).toHaveText(/Your first one\. A small step that counts\./);
    await expect(cheer(page)).toHaveAttribute("data-big", "true");
    await open(page, "Thanks");
    await page.locator("textarea").first().fill("Thank you, me.");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(cheer(page)).toHaveText(/Everything you planned for today is done\. Well looked after\./);
    // it is a status message, gone once you move on
    await page.getByRole("button", { name: "Your week" }).click();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(cheer(page)).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(/streak/i);
  });

  test("a quiet line when more is planned", async ({ page }) => {
    await signUp(page);
    await choose(page, "How was today?", "Thanks", "Words for tomorrow");
    for (const t of ["How was today?", "Thanks"]) {
      await open(page, t);
      await page.locator("textarea, input[type=text]").first().fill("Ok");
      await page.getByRole("button", { name: "Save" }).click();
    }
    await expect(cheer(page)).toHaveAttribute("data-big", "false");
    await expect(cheer(page)).toHaveText(/Noted\. That was a kind thing to do for yourself\./);
  });
});

test.describe("log yesterday", () => {
  test("fill in last night's sleep for yesterday: counts for yesterday, not today, and shows in Your week", async ({ page }) => {
    const email = await signUp(page);
    await choose(page, "Last night's sleep");
    await open(page, "Last night's sleep");
    const when = page.getByRole("group", { name: "When was this?" });
    await expect(when.getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "true");
    await when.getByRole("button", { name: "Yesterday" }).click();
    await page.getByLabel("Went to bed").fill("23:00");
    await page.getByLabel("Woke up", { exact: true }).fill("06:30");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(cheer(page)).toHaveText(/Noted for yesterday/);
    await expect(page.getByTestId("tile-sleep_log")).toHaveAttribute("data-done", "false");
    await saved(page);
    // reopen: today is empty, yesterday is prefilled
    await open(page, "Last night's sleep");
    await expect(page.getByLabel("Went to bed")).toHaveValue("");
    await when.getByRole("button", { name: "Yesterday" }).click();
    await expect(page.getByLabel("Went to bed")).toHaveValue("23:00");
    await expect(page.getByText("You already noted this today")).toHaveCount(0);
    await page.getByRole("button", { name: "Back" }).click();
    // on the account (another device), in the week
    await signOut(page);
    await signIn(page, email);
    await page.getByRole("button", { name: "Your week" }).click();
    await expect(page.locator("body")).toContainText("7 h 30 min");
  });

  test("changing yesterday's entry replaces it, does not add a second", async ({ page }) => {
    await signUp(page);
    await choose(page, "How was today?");
    for (const w of ["Tired", "Fine"]) {
      await open(page, "How was today?");
      await page.getByRole("group", { name: "When was this?" }).getByRole("button", { name: "Yesterday" }).click();
      await page.getByLabel("Today in one word").fill(w);
      await page.getByRole("button", { name: "Save" }).click();
    }
    await saved(page);
    const stored = await page.evaluate(() => localStorage.getItem("swa.logs") ?? "");
    expect(stored.match(/"activityId":"reflection"/g)?.length).toBe(1);
    expect(stored).toContain("Fine");
  });
});

test("privacy: a second person on the same browser sees none of the first one's plan settings", async ({ page }) => {
  await signUp(page);
  await toChooser(page);
  await goal(page, "move").getByRole("button", { name: "Add these: Move more" }).click();
  await expect(goal(page, "move").getByRole("status")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await signOut(page);
  await signUp(page, undefined, "Bindu");
  await toChooser(page);
  await expect(goal(page, "move").getByRole("button", { name: "Add these: Move more" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Added Exercise", exact: true })).toHaveCount(0);
});
