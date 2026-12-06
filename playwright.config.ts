import { defineConfig, devices } from '@playwright/test';

// Яндекс Браузер работает на Chromium, поэтому проверяем в Chromium.
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:4173/',
    ...devices['Desktop Chrome'],
    viewport: { width: 960, height: 540 },
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173/',
    reuseExistingServer: true,
  },
});
