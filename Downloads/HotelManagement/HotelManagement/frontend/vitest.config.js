import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  test: {
    environment: "jsdom",

    globals: true,

    setupFiles: ["./src/tests/setup.js"],

    include: [
      "src/**/*.test.js",
      "src/**/*.test.jsx",
    ],

    clearMocks: true,

    restoreMocks: true,

    coverage: {
      provider: "v8",

      reporter: [
        "text",
        "html",
        "json-summary",
      ],

      reportsDirectory: "./coverage",

      include: [
        "src/**/*.{js,jsx}",
      ],

      exclude: [
        "src/tests/**",
        "src/main.jsx",
        "src/**/*.test.*",
        "src/assets/**",
      ],
    },
  },
});