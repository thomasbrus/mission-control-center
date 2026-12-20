import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "client",
          environment: "node",
          include: ["packages/client/test/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "ui",
          environment: "jsdom",
          include: ["packages/ui/test/**/*.test.{ts,tsx}"],
        },
      },
      "./apps/web/vitest.config.ts",
    ],
  },
})
