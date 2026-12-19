import { expect, test, type Page } from "@playwright/test";
import { addWater, choose, PASSWORD, saved, signIn, signOut, signUp } from "./helpers";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const title = (d: Date) => d.toLocaleString("en-GB", { month: "long", year: "numeric" });
const monthsBack = (d: Date) => { const t = new Date(); return (t.getFullYear() - d.getFullYear()) * 12 + t.getMonth() - d.getMonth(); };

/** As another device would: save entries straight through the API. */
async function saveFromAnotherDevice(page: Page, email: string, entries: { activityId: string; day: string; value: object }[]) {
  const login = await page.request.post("/api/v1/auth/login", { data: { email, password: PASSWORD } });
  const { accessToken } = await login.json();
  const r = await page.request.post("/api/v1/me/logs/batch", {
    headers: { authorization: `Bearer ${accessToken}` },
    data: { entries: entries.map((e) => ({ id: crypto.randomUUID(), at: new Date().toISOString(), ...e })), deleted: [] },
  });
  expect((await r.json()).accepted).toHaveLength(entries.length);
}

async function openMonth(page: Page) {
  await page.getByRole("button", { name: "Your week" }).click();
  await page.getByRole("button", { name: "See your month" }).click();
  await expect(page.getByRole("heading", { name: "Your month" })).toBeVisible();
}

async function goBackTo(page: Page, d: Date) {
  for (let i = 0; i < monthsBack(d); i++) await page.getByRole("button", { name: "Earlier month" }).click();
  await expect(page.getByTestId("month-title")).toHaveText(title(d));
}

test.describe("Your month", () => {
  test("today is picked and shows what was noted, calmly", async ({ page }) => {
    await signUp(page);
    await choose(page, "Water");
    await page.getByRole("group", { name: "How are you today?" }).getByRole("button", { name: "Good", exact: true }).click();
    await addWater(page, 2);
    await saved(page);
    await openMonth(page);
    const now = new Date();
    await expect(page.getByTestId("month-title")).toHaveText(title(now));
    await expect(page.getByTestId("month-message")).toHaveText(`You looked after yourself on 1 day in ${now.toLocaleString("en-GB", { month: "long" })}. That counts.`);
    const cell = page.getByTestId(`cal-${iso(now)}`);
    await expect(cell).toHaveAttribute("aria-pressed", "true");
    await expect(cell).toHaveAccessibleName(/\(today\): 2 activities, felt good/);
    const detail = page.getByTestId("day-detail");
    await expect(detail.locator("li", { hasText: "Water" })).toContainText("2 glasses");
    await expect(detail.locator("li", { hasText: "How are you today?" })).toContainText("Good");
    await expect(page.getByTestId("month-mood")).toHaveText("You checked in on 1 day.");
    await expect(page.getByRole("button", { name: "Later month" })).toBeDisabled();
    // back goes to the week, then Today
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("heading", { name: "Your week" })).toBeVisible();
  });

  test("days still to come cannot be picked; a quiet day says so kindly", async ({ page }) => {
    await signUp(page);
    await openMonthFromEmpty(page);
    const tomorrow = daysAgo(-1);
    if (tomorrow.getMonth() === new Date().getMonth()) await expect(page.getByTestId(`cal-${iso(tomorrow)}`)).toBeDisabled();
    await expect(page.getByTestId("month-message")).toContainText("One small thing is enough.");
    await expect(page.getByTestId("day-detail")).toContainText("Nothing noted on this day. That is all right.");
    await expect(page.locator("body")).not.toContainText(/missed|streak|failed/i);
  });

  test("a month-old entry from another device shows in an earlier month after signing in here", async ({ page }) => {
    const email = await signUp(page);
    const old = daysAgo(40);
    await saveFromAnotherDevice(page, email, [
      { activityId: "water", day: iso(old), value: { n: 3 } },
      { activityId: "sleep_log", day: iso(old), value: { bed: "22:30", woke: "06:00" } },
      { activityId: "gratitude", day: iso(old), value: { text: "my private words" } },
    ]);
    await page.reload(); // a fresh start fetches every kept day
    await expect(page.getByText("Signed in as Anu")).toBeVisible();
    await openMonthFromEmpty(page);
    await goBackTo(page, old);
    await page.getByTestId(`cal-${iso(old)}`).click();
    const detail = page.getByTestId("day-detail");
    await expect(detail.locator("li", { hasText: "Water" })).toContainText("3 glasses");
    await expect(detail.locator("li", { hasText: "Last night's sleep" })).toContainText("About 7 h 30 min of sleep");
    await expect(detail.locator("li", { hasText: "Thanks" })).toContainText("Written");
    await expect(page.locator("body")).not.toContainText("my private words"); // the calendar never shows what was written
    await expect(page.getByTestId("month-sleep")).toHaveText("About 7 h 30 min of sleep, on the one night you noted it.");
    // forward again, up to this month
    await page.getByRole("button", { name: "Later month" }).click();
    const later = new Date(old.getFullYear(), old.getMonth() + 1, 1);
    await expect(page.getByTestId("month-title")).toHaveText(title(later));
  });

  test("can be used with the keyboard: pick a day with Enter", async ({ page }) => {
    const email = await signUp(page);
    const old = daysAgo(1);
    await saveFromAnotherDevice(page, email, [{ activityId: "water", day: iso(old), value: { n: 2 } }]);
    await page.reload();
    await openMonthFromEmpty(page);
    await goBackTo(page, old);
    await page.getByTestId(`cal-${iso(old)}`).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId(`cal-${iso(old)}`)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("day-detail").locator("li", { hasText: "Water" })).toContainText("2 glasses");
  });

  test("goes back three months at most, and says why", async ({ page }) => {
    await signUp(page);
    await openMonthFromEmpty(page);
    for (let i = 0; i < 4 && await page.getByRole("button", { name: "Earlier month" }).isEnabled(); i++)
      await page.getByRole("button", { name: "Earlier month" }).click();
    await expect(page.getByRole("button", { name: "Earlier month" })).toBeDisabled();
    await expect(page.getByTestId("month-older")).toHaveText("This device keeps the last three months.");
    await expect(page.getByTestId("month-title")).toHaveText(title(daysAgo(92)));
  });

  test("works with the server unreachable, from what is kept on this device", async ({ page }) => {
    const email = await signUp(page);
    await choose(page, "Water"); // while online
    const old = daysAgo(50);
    await saveFromAnotherDevice(page, email, [{ activityId: "food", day: iso(old), value: { n: 2 } }]);
    await page.reload();
    await saved(page);
    await page.route("**/api/v1/**", (r) => r.abort());
    await page.reload();
    await expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "down");
    await openMonthFromEmpty(page);
    await goBackTo(page, old);
    await page.getByTestId(`cal-${iso(old)}`).click();
    await expect(page.getByTestId("day-detail").locator("li", { hasText: "Meals" })).toContainText("2 meals");
  });

  test("on a shared browser, the next person never sees the last person's month", async ({ page }) => {
    const email = await signUp(page);
    const old = daysAgo(35);
    await saveFromAnotherDevice(page, email, [{ activityId: "water", day: iso(old), value: { n: 1 } }]);
    await page.reload();
    await saved(page);
    await signOut(page);
    await signUp(page, undefined, "Biju");
    await expect(page.getByRole("button", { name: "Your week" })).toBeHidden();
    await openMonthFromEmpty(page);
    await goBackTo(page, old);
    await expect(page.getByTestId(`cal-${iso(old)}`)).toHaveAccessibleName(/nothing noted/);
    await expect(page.getByTestId("month-message")).toContainText("Nothing noted in");
    // and the first person still has theirs
    await page.getByRole("button", { name: "Back" }).click();
    await page.getByRole("button", { name: "Back" }).click();
    await signOut(page);
    await signIn(page, email);
    await openMonthFromEmpty(page);
    await goBackTo(page, old);
    await expect(page.getByTestId(`cal-${iso(old)}`)).toHaveAccessibleName(/1 activity/);
  });
});

/** Your week is reached from Today once there is a plan; with none, add one quietly first. */
async function openMonthFromEmpty(page: Page) {
  if (!(await page.getByRole("button", { name: "Your week" }).isVisible())) await choose(page, "Water");
  await openMonth(page);
}
