import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
    testDir: "./e2e",
    use: {
        baseURL: "http://localhost:5173/PublicHolidays/",
        viewport: { width: 1280, height: 800 },
    },
    webServer: {
        command: "npm run dev",
        url: "http://localhost:5173/PublicHolidays/",
        reuseExistingServer: true,
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
    ],
});
