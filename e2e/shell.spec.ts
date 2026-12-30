import { expect, test } from "@playwright/test";

test("renders the SEAAS project foundation shell", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/SEAAS/);
  await expect(page.getByRole("link", { name: "SEAAS home" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Every examination\./ })).toBeVisible();
  await expect(page.getByText("Build 01", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
});
test("provides a working skip link target", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
});
