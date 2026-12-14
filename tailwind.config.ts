import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // All theme-aware tokens resolve to CSS variables (RGB triplets) so the
        // two modes (app/globals.css, :root[data-seeded-mode=…]) restyle the
        // whole UI at once.
        cream: "rgb(var(--c-bg) / <alpha-value>)",
        card: "rgb(var(--c-card) / <alpha-value>)",
        grass: {
          DEFAULT: "rgb(var(--c-primary) / <alpha-value>)",
          50: "rgb(var(--c-primary-50) / <alpha-value>)",
          100: "rgb(var(--c-primary-100) / <alpha-value>)",
          // Range-bar "team range" fill + the budget chart's "travel"
          // segment — see app/globals.css's dark-mode block comment for why
          // this exists.
          300: "rgb(var(--c-primary-300) / <alpha-value>)",
          600: "rgb(var(--c-primary-600) / <alpha-value>)",
          700: "rgb(var(--c-primary-700) / <alpha-value>)",
          800: "rgb(var(--c-primary-800) / <alpha-value>)",
          900: "rgb(var(--c-primary-900) / <alpha-value>)",
        },
        lime: {
          accent: "rgb(var(--c-lime) / <alpha-value>)",
        },
        // Design system v2 rule 8: green on light, lime on dark. Falls back
        // to the primary wherever --c-focus is not defined.
        focus: "rgb(var(--c-focus, var(--c-primary)) / <alpha-value>)",
        // Fixed in both modes — see app/globals.css: text/borders sitting
        // directly on a solid bg-lime-accent fill (bright in both modes).
        "on-lime": "rgb(var(--c-on-lime) / <alpha-value>)",
        leaf: {
          accent: "rgb(var(--c-leaf) / <alpha-value>)",
        },
        tennis: "rgb(var(--c-tennis) / <alpha-value>)",
        ink: "rgb(var(--c-ink) / <alpha-value>)",
        stone: {
          DEFAULT: "rgb(var(--c-stone) / <alpha-value>)",
          light: "rgb(var(--c-stone-light) / <alpha-value>)",
        },
        line: "rgb(var(--c-line) / <alpha-value>)",
        gold: "rgb(var(--c-gold) / <alpha-value>)",
        "on-primary": "rgb(var(--c-on-primary) / <alpha-value>)",
        "error-bg": "rgb(var(--c-error-bg) / <alpha-value>)",
        error: "rgb(var(--c-error) / <alpha-value>)",
        "error-strong": "rgb(var(--c-error-strong) / <alpha-value>)",
        // Fixed in both modes — see app/globals.css: the one solid
        // destructive-button fill that always pairs with white text.
        "error-solid": "rgb(var(--c-error-solid) / <alpha-value>)",
        "error-solid-hover": "rgb(var(--c-error-solid-hover) / <alpha-value>)",
        // Seeded-only: the recurring input/secondary-button border + hover
        // tint, formerly hardcoded as border-[#D6D3C8]/hover:bg-[#F1EFE8]
        // across components/seeded/* — see app/globals.css for why.
        input: "rgb(var(--c-input-border) / <alpha-value>)",
        "subtle-hover": "rgb(var(--c-subtle-hover) / <alpha-value>)",
        // Seeded-only: the sidebar/mobile-header/inset-row quiet surface,
        // formerly hardcoded as bg-[#FBFAF7] — see app/globals.css.
        panel: "rgb(var(--c-panel-bg) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        // Restored to the real display serif (Cormorant Garamond, already
        // loaded) rather than faking italics with Inter — this is the font
        // the "Seeded" wordmark, italic accent words, and numbered section
        // markers all render in across the site.
        serif: ["var(--font-cormorant)", "Georgia", "serif"],
        // Seeded design system's display/headline face (components/seeded/*).
        // Inter Tight, per the pixel-exact mockups.
        seeded: ["var(--font-inter-tight)", "ui-sans-serif", "system-ui", "sans-serif"],
        // JetBrains Mono — see --font-mono-active in globals.css.
        mono: ["var(--font-mono-active)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        card: "14px",
        pill: "999px",
      },
      borderWidth: {
        hairline: "0.5px",
      },
      maxWidth: {
        // The one page container. --content-max is the text width: 1160px,
        // stepping up on big screens (app/globals.css, "Big screens"); the
        // 3rem is the container's 24px padding on each side.
        content: "calc(var(--content-max, 1160px) + 3rem)",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0.01" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.15s ease-out backwards",
      },
      // Two shadow levels, and only two (docs/LAYOUT_RULES.md §10, 2026-12-14).
      // `rest` is a surface that sits on the page (a switch's thumb, the
      // recommended plan). `raise` is something above the page (a menu, a
      // dialog, a toast, the home page's product preview). Each follows the
      // theme. There were eight; lib/design-tokens.test.ts keeps it at two.
      boxShadow: {
        rest: "var(--s-elevation-1)",
        raise: "var(--s-elevation-2)",
      },
      // One timing for small motion (a hover, a chevron, a switch) and one
      // for page motion (a drawer, a dialog, a sheet). §10.
      transitionDuration: {
        DEFAULT: "150ms",
        150: "150ms",
        300: "300ms",
      },
      transitionTimingFunction: {
        DEFAULT: "cubic-bezier(0.4, 0, 0.2, 1)",
        page: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
