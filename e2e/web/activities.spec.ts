import { expect, test, type Page } from "@playwright/test";
import { addWater, choose, saved, signUp } from "./helpers";

const tile = (page: Page, title: string) => page.locator(".tile", { hasText: title });
const open = (page: Page, title: string) => page.getByRole("button", { name: `Open ${title}`, exact: true }).click();
const save = (page: Page) => page.getByRole("button", { name: "Save" }).click();

test("checklist: tick, save, see it on Today, change it later (replaced, not added)", async ({ page }) => {
  await signUp(page);
  await choose(page, "My space");
  await open(page, "My space");
  await page.getByLabel("Made the bed").check();
  await page.getByLabel("Packed my bag").check();
  await save(page);
  await expect(tile(page, "My space")).toContainText("2 of 5 done");
  await expect(tile(page, "My space")).toHaveAttribute("data-done", "true");
  await saved(page);

  await page.evaluate(() => localStorage.removeItem("swa.logs"));
  await page.reload();
  await expect(tile(page, "My space")).toContainText("2 of 5 done");
  await open(page, "My space");
  await expect(page.getByLabel("Made the bed")).toBeChecked();
  await page.getByLabel("Cleaned the room").check();
  await save(page);
  await expect(tile(page, "My space")).toContainText("3 of 5 done");
  await saved(page);
  await page.evaluate(() => localStorage.removeItem("swa.logs"));
  await page.reload();
  await expect(tile(page, "My space")).toContainText("3 of 5 done");
});

test("sleep log: needs bed and wake times; shows hours slept", async ({ page }) => {
  await signUp(page);
  await choose(page, "Last night's sleep");
  await open(page, "Last night's sleep");
  await page.getByLabel("Went to bed").fill("23:00");
  await save(page);
  await expect(page.getByRole("alert")).toContainText('Please fill in "Woke up"');
  await page.getByLabel("Woke up").fill("06:30");
  await page.getByLabel(/anything that disturbed/i).fill("Rain on the roof");
  await save(page);
  await expect(tile(page, "Last night's sleep")).toContainText("About 7 h 30 min of sleep");
});

test("my promise: shows the user's name and keeps their words", async ({ page }) => {
  await signUp(page, undefined, "Anu");
  await choose(page, "My promise");
  await open(page, "My promise");
  await expect(page.getByText("I, Anu, give myself assurance")).toBeVisible();
  await save(page);
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel(/I will not harm myself, as/).fill("my family and I matter");
  await save(page);
  await expect(tile(page, "My promise")).toContainText("Written today");
  await open(page, "My promise");
  await expect(page.getByLabel(/I will not harm myself, as/)).toHaveValue("my family and I matter");
});

test("reflection, joy list and exercise", async ({ page }) => {
  await signUp(page);
  await choose(page, "How was today?", "Things that bring joy", "Exercise");

  await open(page, "How was today?");
  await save(page);
  await expect(page.getByRole("alert")).toContainText("at least one");
  await page.getByLabel("Today in one word").fill("steady");
  await save(page);
  await expect(tile(page, "How was today?")).toContainText("Written today");

  await open(page, "Things that bring joy");
  await page.getByLabel("Item 1", { exact: true }).fill("Music");
  await page.getByRole("button", { name: "Add another" }).click();
  await page.getByLabel("Item 2", { exact: true }).fill("Tea on the veranda");
  await page.getByRole("button", { name: "Add another" }).click();
  await page.getByLabel("Item 3", { exact: true }).fill("Calling my sister");
  await save(page);
  await expect(tile(page, "Things that bring joy")).toContainText("3 on your list");

  await open(page, "Exercise");
  await page.getByLabel(/how long/i).fill("500");
  await save(page);
  await expect(page.getByRole("alert")).toContainText("1 to 300");
  await page.getByLabel(/how long/i).fill("25");
  await save(page);
  await expect(tile(page, "Exercise")).toContainText("25 minutes");
  await saved(page);
});

test("an activity saved offline is kept and reaches the account later", async ({ page, context }) => {
  await signUp(page);
  await choose(page, "Words for tomorrow");
  await saved(page);
  await context.setOffline(true);
  await open(page, "Words for tomorrow");
  await page.getByLabel(/a line to carry you/i).fill("One step at a time.");
  await save(page);
  await expect(tile(page, "Words for tomorrow")).toContainText("Written today");
  await context.setOffline(false);
  await saved(page);
  await page.evaluate(() => localStorage.removeItem("swa.logs"));
  await page.reload();
  await expect(tile(page, "Words for tomorrow")).toContainText("Written today");
});

test("activities still waiting for recordings show as Coming soon", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Choose activities" }).click();
  for (const id of ["move_music", "body_relax", "safety_net"]) await expect(page.getByTestId(`option-${id}`)).toContainText("Coming soon");
});

test("your week: a calm summary of what was done, sleep and water", async ({ page }) => {
  await signUp(page);
  await choose(page, "Water", "Last night's sleep");
  await addWater(page, 3);
  await open(page, "Last night's sleep");
  await page.getByLabel("Went to bed").fill("22:30");
  await page.getByLabel("Woke up").fill("06:30");
  await save(page);
  await page.getByRole("button", { name: "Your week" }).click();
  await expect(page.getByRole("heading", { name: "Your week" })).toBeVisible();
  await expect(page.getByText("You looked after yourself on 1 day this week. That counts.")).toBeVisible();
  await expect(page.getByTestId("week-sleep")).toHaveText("About 8 h of sleep, on the one night you noted it.");
  await expect(page.getByTestId("week-water")).toHaveText("About 3 glasses a day, on days you noted it.");
  await expect(page.getByRole("listitem", { name: "Today: 2 activities" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: "Your week" })).toBeVisible();
});
