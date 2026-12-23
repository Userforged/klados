import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testMatch: 'test/*.browser.ts',
    projects: ['Desktop Chrome', 'Desktop Firefox', 'Desktop Safari'].map((name) => ({ name, use: devices[name] })),
});
