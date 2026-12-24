import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testMatch: 'test/*.browser.ts',
    use: { baseURL: 'http://127.0.0.1:8000', screenshot: 'only-on-failure' },
    webServer: { command: 'npm run demo', url: 'http://127.0.0.1:8000/package.json' },
    projects: ['Desktop Chrome', 'Desktop Firefox', 'Desktop Safari'].map((name) => ({ name, use: devices[name] })),
});
