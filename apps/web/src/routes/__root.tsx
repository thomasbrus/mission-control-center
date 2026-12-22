import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router"
import { useLayoutEffect } from "react"

import appCss from "@workspace/ui/globals.css?url"

import { ControlCenterPage } from "../components/control-center"
import { THEME_INIT_SCRIPT, applySavedDarkMode } from "../lib/theme"
import { m } from "../paraglide/messages"
import { getLocale } from "../paraglide/runtime"

export const Route = createRootRoute({
  component: ControlCenterPage,
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: m.app_name(),
      },
      {
        name: "description",
        content: m.app_tagline(),
      },
      {
        name: "theme-color",
        content: "#091022",
      },
      {
        property: "og:title",
        content: m.app_name(),
      },
      {
        property: "og:description",
        content: m.app_tagline(),
      },
      {
        property: "og:url",
        content: "https://missioncontrolcenter.app",
      },
    ],
    links: [
      {
        rel: "icon",
        type: "image/svg+xml",
        href: "/favicon.svg",
      },
      {
        rel: "icon",
        href: "/favicon.ico",
        sizes: "any",
      },
      {
        rel: "manifest",
        href: "/manifest.json",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),
  notFoundComponent: () => (
    <main className="container mx-auto p-4 pt-16">
      <h1>{m.app_not_found_code()}</h1>
      <p>{m.app_not_found_description()}</p>
    </main>
  ),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  useLayoutEffect(applySavedDarkMode, [])

  return (
    <html lang={getLocale()} className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
