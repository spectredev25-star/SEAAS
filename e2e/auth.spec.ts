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
  await expect(page).toHaveURL(/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to SEAAS" })).toBeVisible();
});

test("student detail routes are protected from unauthenticated users", async ({ page }) => {
  await page.goto("/app/academic/students/70000000-0000-4000-8000-000000000001");
  await expect(page).toHaveURL(/login$/);
});

test("password recovery request page is available", async ({ page }) => {
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send recovery instructions" })).toBeVisible();
});

test("invitation tokens are not consumed until the recipient explicitly verifies", async ({ page }) => {
  let verificationRequests = 0;
  await page.route("**/auth/v1/verify", async (route) => {
    verificationRequests += 1;
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: "otp_expired", msg: "Email link is invalid or has expired" }),
    });
  });

  await page.goto("/auth/invite/callback#token_hash=test-one-time-token&type=invite");
  const verifyButton = page.getByRole("button", { name: "Verify invitation and continue" });
  await expect(verifyButton).toBeVisible();
  expect(verificationRequests).toBe(0);

  // Refreshing the landing page must preserve the unconsumed fragment token.
  await page.reload();
  await expect(page.getByRole("button", { name: "Verify invitation and continue" })).toBeVisible();
  expect(verificationRequests).toBe(0);

  await page.getByRole("button", { name: "Verify invitation and continue" }).click();
  await expect(page.getByText(/invalid, expired, or already used/i)).toBeVisible();
  await expect(page.getByRole("link", { name: /recover your password/i })).toBeVisible();
  expect(verificationRequests).toBe(1);
});
