import { expect, type Page } from "@playwright/test";

export const newEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
export const PASSWORD = "calm-water-42";

/** Create an account through the Welcome screen; ends on Today. */
export async function signUp(page: Page, email = newEmail(), name = "Anu") {
  await page.goto("/");
  await page.getByLabel(/what should we call you/i).fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("I am 18 or older").check();
  await page.getByLabel("I have read the privacy note").check();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeVisible();
  return email;
}

/** From Today: open the chooser, add these activities (by title), go back to Today. */
export async function choose(page: Page, ...titles: string[]) {
  await page.getByRole("button", { name: /choose activities|change my activities/i }).click();
  for (const t of titles) await page.getByRole("button", { name: `Add ${t}`, exact: true }).click();
  for (const t of titles) await expect(page.getByRole("button", { name: `Added ${t}`, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
}

/** Sign in from the Welcome screen; ends on Today. */
export async function signIn(page: Page, email: string, name = "Anu") {
  await page.getByRole("tab", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeVisible();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "A small space for you" })).toBeVisible();
}

export const waterTile = (page: Page) => page.locator(".tile", { hasText: "Water" });
export async function addWater(page: Page, times = 1) {
  for (let i = 0; i < times; i++) await waterTile(page).getByRole("button", { name: /add one glass/i }).click();
}
export const saved = (page: Page) => expect(page.getByTestId("server-status")).toHaveAttribute("data-state", "up");

/** The 6-digit code from the newest reset email to this address (read from mailpit, the dev mail catcher). */
export async function resetCode(email: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const r = await fetch(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const m = (await r.json()).messages?.[0];
    if (m) return /(\d{6})/.exec(m.Subject)![1];
    await new Promise((x) => setTimeout(x, 200));
  }
  throw new Error(`no reset email for ${email}`);
}
