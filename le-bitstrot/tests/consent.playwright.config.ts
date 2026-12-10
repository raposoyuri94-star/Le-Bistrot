import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'.',testMatch:'consent-browser.spec.ts',workers:1,reporter:'list',outputDir:'../.playwright-results/consent',
  use:{baseURL:'http://127.0.0.1:4173/Le-Bistrot/',channel:'msedge',headless:true},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4173',url:'http://127.0.0.1:4173/Le-Bistrot/',reuseExistingServer:true},
});
