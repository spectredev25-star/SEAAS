import { expect, test } from "@playwright/test";

const academicRoutes = [
  "/app/academic",
  "/app/academic/institutions",
  "/app/academic/departments",
  "/app/academic/sessions",
  "/app/academic/semesters",
  "/app/academic/courses",
  "/app/academic/students",
  "/app/academic/lecturers",
];

for (const route of academicRoutes) {
  test("unauthenticated requests to " + route + " are redirected to sign-in", async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Sign in to SEAAS" })).toBeVisible();
  });
}
