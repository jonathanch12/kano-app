import { expect, test, type Page } from "@playwright/test";
import { requireCredentials } from "./support/credentials";

const VIEWPORTS = [
  { name: "mobile", width: 375, height: 812 },
  { name: "desktop", width: 1920, height: 1080 },
] as const;

async function loginWithCredentials(page: Page) {
  const { email, password } = requireCredentials();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
    )
    .toBe(true);
}

test.describe("V17 Environment Moods & Responsive UI E2E", () => {
  test("switches Environment_Mood on /welcome and persists across reload", async ({ page }) => {
    await page.goto("/welcome");
    const group = page.getByRole("radiogroup", { name: "Environment mood" });
    await expect(group).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "morning");

    await group.getByRole("radio", { name: "Riverbank Pine" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "pine");

    await group.getByRole("radio", { name: "Dusk Paddle" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
  });

  for (const vp of VIEWPORTS) {
    test(`keeps zero horizontal overflow and >=44px mood targets at ${vp.name} (${vp.width}px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      await page.goto("/welcome");
      await expectNoHorizontalOverflow(page);

      const group = page.getByRole("radiogroup", { name: "Environment mood" });
      for (const label of ["Morning Mist", "Riverbank Pine", "Dusk Paddle"]) {
        const box = await group.getByRole("radio", { name: label }).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }

      await loginWithCredentials(page);
      await expectNoHorizontalOverflow(page);
    });
  }
});
