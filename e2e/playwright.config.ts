import { defineConfig, devices } from '@playwright/test';

/**
 * Casos del Plan de Pruebas v1.1 contra el entorno local (`docker compose up --build`, modo demo).
 * Cada prueba se llama como su caso («CP-18 …») para cruzarla con el plan y con el informe.
 *
 *   E2E_BASE_URL    frontend + API detrás de Nginx (por defecto http://localhost:8080)
 *   E2E_ASSET_URL   Asset Service directo, solo para CP-09 (por defecto http://localhost:3001)
 */
export default defineConfig({
  testDir: './tests',
  // Los casos comparten la base de datos: en serie, para que un caso no altere los conteos de otro.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  outputDir: './test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: './playwright-report', open: 'never' }],
    ['json', { outputFile: './test-results/results.json' }],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
