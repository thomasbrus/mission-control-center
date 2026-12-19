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
      "./apps/web/vitest.config.ts",
    ],
  },
})
