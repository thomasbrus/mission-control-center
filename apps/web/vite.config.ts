import { paraglideVitePlugin } from "@inlang/paraglide-js"
import babel from "@rolldown/plugin-babel"
import tailwindcss from "@tailwindcss/vite"
import { devtools } from "@tanstack/devtools-vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react"
import { nitro } from "nitro/vite"
import { defineConfig, type Plugin } from "vite"

const DEV_HOST = "pybricks-control-center.localhost"

function ignoreModuleLevelDirective<T extends { code?: string }>(
  warning: T,
  defaultHandler: (warning: T) => void
) {
  if (warning.code === "MODULE_LEVEL_DIRECTIVE") return
  defaultHandler(warning)
}

function customLocalhostUrl(host: string): Plugin {
  return {
    name: "custom-localhost-url",
    configureServer(server) {
      const originalPrintUrls = server.printUrls.bind(server)
      server.printUrls = () => {
        const address = server.httpServer?.address()
        const port =
          address && typeof address === "object"
            ? address.port
            : server.config.server.port
        const protocol = server.config.server.https ? "https" : "http"
        server.config.logger.info(
          `  ➜  Local:   ${protocol}://${host}:${port}/`
        )
        if (!address) {
          originalPrintUrls()
        }
      }
    },
  }
}

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  server: {
    host: "127.0.0.1",
    port: 3000,
    allowedHosts: [DEV_HOST],
  },
  preview: {
    host: "127.0.0.1",
    allowedHosts: [DEV_HOST],
  },
  build: {
    rolldownOptions: {
      onwarn: ignoreModuleLevelDirective,
    },
  },
  plugins: [
    customLocalhostUrl(DEV_HOST),
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      strategy: ["cookie", "preferredLanguage", "globalVariable", "baseLocale"],
    }),
    devtools(),
    nitro({
      rollupConfig: {
        onwarn: ignoreModuleLevelDirective,
      },
    }),
    tailwindcss(),
    tanstackStart({
      router: {
        routeFileIgnorePattern: "\\.(test|spec)\\.(ts|tsx|js|jsx)$",
      },
    }),
    viteReact(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
})

export default config
