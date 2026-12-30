import { expect, test } from "@playwright/test";

test("login page is available without public registration", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in to SEAAS" })).toBeVisible();
  await expect(page.getByLabel("Institutional email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByText(/public registration is not available/i)).toBeVisible();
});

test("unauthenticated users cannot access the protected account page", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to SEAAS" })).toBeVisible();
});

test("academic workspace is protected from unauthenticated users", async ({ page }) => {
  await page.goto("/app/academic/students");
  await expect(page).toHaveURL(/\\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to SEAAS" })).toBeVisible();
});

test("student detail routes are protected from unauthenticated users", async ({ page }) => {
  await page.goto("/app/academic/students/70000000-0000-4000-8000-000000000001");
  await expect(page).toHaveURL(/\\/login$/);
});

test("password recovery request page is available", async ({ page }) => {
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send recovery instructions" })).toBeVisible();
});
