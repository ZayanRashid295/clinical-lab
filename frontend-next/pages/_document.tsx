import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <link rel="icon" type="image/png" sizes="32x32" href="/uscorly-icon-32.png" />
        <link rel="icon" type="image/svg+xml" href="/uscorly-icon.svg" />
        <link rel="apple-touch-icon" href="/uscorly-icon-180.png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  const UI_CONFIG_KEY = "ui-config";
                  let theme = "light"; // Default theme (must match DEFAULT_UI_CONFIG.theme)
                  const storedConfig = localStorage.getItem(UI_CONFIG_KEY);
                  if (storedConfig) {
                    const parsedConfig = JSON.parse(storedConfig);
                    if (parsedConfig.theme) {
                      theme = parsedConfig.theme;
                    }
                  } else {
                    // Fallback for legacy theme key
                    const legacyTheme = localStorage.getItem("theme");
                    if (legacyTheme === "light" || legacyTheme === "dark") {
                      theme = legacyTheme;
                      // Migrate legacy theme to new config format
                      localStorage.setItem(UI_CONFIG_KEY, JSON.stringify({ theme: legacyTheme }));
                    }
                  }
                  // Apply theme immediately before React hydrates
                  if (theme === "dark") {
                    document.documentElement.classList.add("dark");
                  } else {
                    document.documentElement.classList.remove("dark");
                  }
                } catch (e) {
                  console.error("Failed to apply theme from localStorage:", e);
                }
              })();
            `,
          }}
        />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
