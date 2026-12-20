import { test, expect } from "@playwright/test";

async function ensureHighlightLongHolidays(page: import("@playwright/test").Page) {
    const checkbox = page.locator("#highlightLongHolidays");
    if ((await checkbox.count()) > 0 && !(await checkbox.isChecked())) {
        await checkbox.check();
        await page.waitForTimeout(200);
    }
}

test.describe("Verification screenshots", () => {
    test("breaks-desktop", async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto("/PublicHolidays/Holidays#mode=breaks&countries=LV&date=2026-01-01");
        await page.waitForLoadState("networkidle");

        const dateTiles = page.locator("[class*=\"dateTile\"]");
        if ((await dateTiles.count()) === 0) {
            const breaksTab = page.getByRole("button", { name: /breaks/i }).first();
            if ((await breaksTab.count()) > 0) {
                await breaksTab.click();
                await page.waitForLoadState("networkidle");
            }
        }

        await expect(page.locator("[class*=\"dateTile\"]").first()).toBeVisible();
        await page.screenshot({ path: "e2e/screenshots/breaks-desktop.png" });
    });

    test("year-long-holidays-desktop", async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto("/PublicHolidays/Holidays#mode=year&countries=LV&date=2026-01-01");
        await page.waitForLoadState("networkidle");
        await ensureHighlightLongHolidays(page);
        await page.waitForTimeout(200);
        await page.screenshot({
            path: "e2e/screenshots/year-long-holidays-desktop.png",
            fullPage: true,
        });
    });

    test("compact-year-long-holidays-mobile", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto("/PublicHolidays/Holidays#mode=compactYear&countries=LV&date=2026-01-01");
        await page.waitForLoadState("networkidle");
        await ensureHighlightLongHolidays(page);
        await page.waitForTimeout(200);
        await page.screenshot({
            path: "e2e/screenshots/compact-year-long-holidays-mobile.png",
        });
    });

    test("month-long-holidays-desktop", async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto("/PublicHolidays/Holidays#mode=month&countries=LV&date=2026-05-01");
        await page.waitForLoadState("networkidle");
        await ensureHighlightLongHolidays(page);
        await page.waitForTimeout(200);
        await page.screenshot({
            path: "e2e/screenshots/month-long-holidays-desktop.png",
        });
    });
});
