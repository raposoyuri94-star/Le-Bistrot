import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: '.', testMatch: ['booking-browser.spec.ts','menu-browser.spec.ts','staff-analytics-browser.spec.ts','staff-workflows-browser.spec.ts'], workers: 1, use: { baseURL: 'http://127.0.0.1:5174/Le-Bistrot/', channel: 'msedge', headless: true }, reporter: 'list', outputDir: '../.playwright-results' });
