/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        demo: {
          50: "#fafafa",
          100: "#f5f5f5",
          200: "#e5e5e5",
          300: "#d4d4d4",
          400: "#a3a3a3",
          500: "#737373",
          600: "#525252",
          700: "#2a2a2a",
          800: "#171717",
          900: "#0f0f0f",
          950: "#050505",
        },
        // Custom color schemes
        primary: {
          50: "var(--color-primary-50)",
          100: "var(--color-primary-100)",
          200: "var(--color-primary-200)",
          300: "var(--color-primary-300)",
          400: "var(--color-primary-400)",
          500: "var(--color-primary-500)",
          600: "var(--color-primary-600)",
          700: "var(--color-primary-700)",
          800: "var(--color-primary-800)",
          900: "var(--color-primary-900)",
          // Plain `bg-primary` / `text-primary` (used by the shared button, badge,
          // progress and many pages) were undefined, so they rendered colourless.
          DEFAULT: "rgba(var(--color-primary-600-rgb), <alpha-value>)",
          foreground: "#ffffff",
        },
        secondary: {
          50: "var(--color-secondary-50)",
          100: "var(--color-secondary-100)",
          200: "var(--color-secondary-200)",
          300: "var(--color-secondary-300)",
          400: "var(--color-secondary-400)",
          500: "var(--color-secondary-500)",
          600: "var(--color-secondary-600)",
          700: "var(--color-secondary-700)",
          800: "var(--color-secondary-800)",
          900: "var(--color-secondary-900)",
          DEFAULT: "rgb(var(--ui-secondary) / <alpha-value>)",
          foreground: "rgb(var(--ui-secondary-foreground) / <alpha-value>)",
        },
        // Shared UI tokens that the shadcn-style components reference.
        destructive: {
          DEFAULT: "rgb(var(--ui-destructive) / <alpha-value>)",
          foreground: "#ffffff",
        },
        accent: {
          DEFAULT: "rgb(var(--ui-accent) / <alpha-value>)",
          foreground: "rgb(var(--ui-accent-foreground) / <alpha-value>)",
        },
        popover: {
          DEFAULT: "rgb(var(--ui-popover) / <alpha-value>)",
          foreground: "rgb(var(--ui-popover-foreground) / <alpha-value>)",
        },
        input: "rgb(var(--ui-input) / <alpha-value>)",
        ring: "rgba(var(--color-primary-500-rgb), <alpha-value>)",
        card: {
          DEFAULT: "#ffffff",
          foreground: "#111827",
        },
        background: {
          DEFAULT: "#f9fafb",
        },
        foreground: {
          DEFAULT: "#111827",
        },
        muted: {
          DEFAULT: "#f3f4f6",
          foreground: {
            DEFAULT: "#6b7280",
          },
        },
        border: {
          DEFAULT: "#e5e7eb",
        },
      },
      fontFamily: {
        serif: [
          "var(--font-playfair)",
          "Playfair Display",
          "Georgia",
          "Cambria",
          "Times New Roman",
          "Times",
          "serif",
        ],
        display: [
          "var(--font-playfair)",
          "Playfair Display",
          "Georgia",
          "serif",
        ],
      },
      fontSize: {
        xs: ["0.75rem", { lineHeight: "1rem" }],
        sm: ["0.875rem", { lineHeight: "1.25rem" }],
        base: ["1rem", { lineHeight: "1.5rem" }],
        lg: ["1.125rem", { lineHeight: "1.75rem" }],
        xl: ["1.25rem", { lineHeight: "1.75rem" }],
        "2xl": ["1.5rem", { lineHeight: "2rem" }],
        "3xl": ["1.875rem", { lineHeight: "2.25rem" }],
        "4xl": ["2.25rem", { lineHeight: "2.5rem" }],
        "5xl": ["3rem", { lineHeight: "1" }],
        "6xl": ["3.75rem", { lineHeight: "1" }],
        "7xl": ["4.5rem", { lineHeight: "1" }],
        "8xl": ["6rem", { lineHeight: "1" }],
        "9xl": ["8rem", { lineHeight: "1" }],
      },
      borderRadius: {
        none: "0px",
        sm: "0.125rem",
        DEFAULT: "0.25rem",
        md: "0.375rem",
        lg: "0.5rem",
        xl: "0.75rem",
        "2xl": "1rem",
        "3xl": "1.5rem",
        full: "9999px",
      },
    },
  },
  plugins: [],
};
