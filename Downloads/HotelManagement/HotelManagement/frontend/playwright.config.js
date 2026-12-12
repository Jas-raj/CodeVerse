import {
  defineConfig,
  devices,
} from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",

  fullyParallel: false,

  workers: 1,

  retries: 0,

  timeout: 60000,

  expect: {
    timeout: 10000,
  },

  reporter: [
    ["list"],
    ["html", { open: "never" }],
  ],

  use: {
    baseURL: "http://localhost:5173",

    trace: "retain-on-failure",

    screenshot: "only-on-failure",

    video: "retain-on-failure",
  },

  projects: [
    {
      name: "chromium",

      use: {
        ...devices["Desktop Chrome"],
      },
    },
  ],

  webServer: [
    {
      command: [
        "../.venv/bin/python manage.py migrate",
        "--settings=config.settings_e2e",
        "--noinput",
        "&&",
        "../.venv/bin/python manage.py flush",
        "--settings=config.settings_e2e",
        "--noinput",
        "&&",
        "../.venv/bin/python -m integration_tests.seed_e2e",
        "&&",
        "../.venv/bin/python manage.py runserver",
        "127.0.0.1:8000",
        "--settings=config.settings_e2e",
        "--noreload",
      ].join(" "),

      cwd: "../backend",

      url: "http://127.0.0.1:8000/api/auth/login/",

      reuseExistingServer: false,

      timeout: 120000,
    },

    {
      command:
        "npm run dev -- --host localhost --port 5173 --strictPort",

      url: "http://localhost:5173",

      reuseExistingServer: false,

      timeout: 120000,
    },
  ],
});