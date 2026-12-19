import { defineConfig, type Plugin } from "vite"
import { devtools } from "@tanstack/devtools-vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

const DEV_HOST = "pybricks-control-center.localhost"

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
            : (server.config.server.port ?? 3000)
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
  plugins: [
    customLocalhostUrl(DEV_HOST),
    devtools(),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
