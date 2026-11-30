// Frontend-Tests auf Desktop-, Tablet- und Handy-Profilen.
// Lokal: npm run test:e2e (startet pipeline/serve.py mit den Vercel-Headern)
// Live:  npm run test:live
import { defineConfig, devices } from "@playwright/test";

const BASE = process.env.BASE_URL || "http://127.0.0.1:8419";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.BASE_URL ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: BASE, locale: "de-DE", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: process.env.BASE_URL ? undefined : { command: "python3 pipeline/serve.py 8419", url: BASE, reuseExistingServer: true },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "desktop-firefox", use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 900 } } },
    { name: "desktop-safari", use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 800 } } },
    { name: "laptop-small", use: { ...devices["Desktop Chrome"], viewport: { width: 1024, height: 640 } } },
    { name: "ipad", use: { ...devices["iPad Pro 11"] } },
    { name: "ipad-landscape", use: { ...devices["iPad Pro 11 landscape"] } },
    { name: "iphone", use: { ...devices["iPhone 15"] } },
    { name: "iphone-se", use: { ...devices["iPhone SE"] } },
    { name: "iphone-landscape", use: { ...devices["iPhone 15 landscape"] } },
    { name: "android", use: { ...devices["Pixel 7"] } },
    { name: "android-small", use: { ...devices["Galaxy S9+"] } },
  ],
});
