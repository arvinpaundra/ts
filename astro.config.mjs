import { defineConfig } from "astro/config"
import starlight from "@astrojs/starlight"

export default defineConfig({
  integrations: [
    starlight({
      title: "ts",
      logo: { src: "./src/assets/logo.svg", replacesTitle: true },
      customCss: ["@fontsource-variable/inter", "@fontsource-variable/jetbrains-mono", "./src/styles/theme.css", "./src/styles/ui.css"],
      expressiveCode: {
        themes: ["one-dark-pro"],
        defaultProps: { wrap: true },
        styleOverrides: {
          codeBackground: "var(--code-bg)",
          codeFontFamily: "var(--sl-font-mono)",
          uiFontFamily: "var(--sl-font)",
          borderColor: "var(--sl-color-hairline-light)",
          borderRadius: "var(--radius)",
          frames: {
            editorTabBarBackground: "var(--card)",
            editorActiveTabBackground: "var(--code-bg)",
            editorActiveTabIndicatorTopColor: "var(--border-strong)",
            editorActiveTabIndicatorBottomColor: "transparent",
            frameBoxShadowCssValue: "none"
          }
        }
      },
      components: {
        ThemeProvider: "./src/components/ThemeProvider.astro",
        ThemeSelect: "./src/components/Empty.astro"
      },
      sidebar: [
        { label: "Start", items: [{ label: "Course map", link: "/" }, { label: "Components", link: "/components/" }] },
        { label: "Core", items: [
          { label: "M1 · Foundations", collapsed: true, items: [{ autogenerate: { directory: "m1" } }] },
          { label: "M2 · Modeling the domain", collapsed: true, items: [{ autogenerate: { directory: "m2" } }] },
          { label: "M3 · Generics & composition", collapsed: true, items: [{ autogenerate: { directory: "m3" } }] },
          { label: "M4 · Type-level programming", collapsed: true, items: [{ autogenerate: { directory: "m4" } }] },
          { label: "M5 · Architecture with types", collapsed: true, items: [{ autogenerate: { directory: "m5" } }] },
          { label: "M6 · Functional programming", collapsed: true, items: [{ autogenerate: { directory: "m6" } }] },
        ] },
        { label: "Deep", items: [
          { label: "Inside the checker", collapsed: true, items: [{ autogenerate: { directory: "deep" } }] },
        ] },
        { label: "Extras", items: [
          { label: "T · Testing", collapsed: true, items: [{ autogenerate: { directory: "testing" } }] },
          { label: "D · Declarations & packaging", collapsed: true, items: [{ autogenerate: { directory: "declarations" } }] },
          { label: "C · Concurrency & streams", collapsed: true, items: [{ autogenerate: { directory: "concurrency" } }] },
          { label: "N · Networking", collapsed: true, items: [{ autogenerate: { directory: "networking" } }] },
          { label: "OS · tsbox", collapsed: true, items: [{ autogenerate: { directory: "os" } }] },
        ] },
      ]
    })
  ]
})
