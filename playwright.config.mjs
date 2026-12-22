/**
 * @file    playwright.config.mjs
 * @brief   Tests de bout en bout : vrai navigateur, vrai serveur, WebGPU activé quand disponible.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Localement, Chrome installé (adaptateur WebGPU matériel) ; en CI, Chromium de Playwright
 *          avec l'adaptateur logiciel SwiftShader. Sans WebGPU, WebGPURenderer bascule sur WebGL 2 :
 *          les tests vérifient l'application, pas la carte graphique.
 */

import process from 'node:process';

import { defineConfig } from '@playwright/test';

const PORT = 8130;
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 720 },
    // Sans travelling d'arrivée : chaque test part du trottoir, devant la porte, sans attendre.
    // tests/e2e/arrival.spec.mjs rétablit les animations pour tester l'entrée et la visite.
    reducedMotion: 'reduce',
    channel: CI ? undefined : 'chrome',
    launchOptions: {
      args: [
        '--enable-unsafe-webgpu',
        ...(CI ? ['--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan'] : []),
      ],
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node server.mjs',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: !CI,
    timeout: 30_000,
  },
});
