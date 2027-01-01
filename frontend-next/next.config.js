/** @type {import('next').NextConfig} */
const nextConfig = {
  /** Skip bundling the Gemini SDK into API route chunks (smaller graphs, faster dev compile). */
  serverExternalPackages: ["@google/generative-ai"],
  experimental: {
    /** Tree-shake icon / UI barrels so fewer modules compile per route. */
    optimizePackageImports: [
      "lucide-react",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
      "@radix-ui/react-popover",
      "@radix-ui/react-tooltip",
      "recharts",
      "date-fns",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // No framing by other sites (clickjacking); same-origin embeds still work.
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=()" },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      // Shareable link to the free sample form: the product page with the form in front.
      {
        source: "/landing-page/:track(fcps-1|mdms-1)/medicine-and-allied/free-sample",
        destination: "/landing-page/:track/medicine-and-allied",
      },
    ];
  },
  async redirects() {
    return [
      { source: "/login", destination: "/", permanent: true },
      // Module renamed MedPrepAI → AI Simulation; keep old links working.
      { source: "/medprep-ai", destination: "/ai-simulation", permanent: true },
      { source: "/medprep-ai/:path*", destination: "/ai-simulation/:path*", permanent: true },
      // AI Simulation hidden (see src/app/config/features.ts). Not permanent, so it can come back.
      { source: "/ai-simulation", destination: "/dashboard", permanent: false },
      { source: "/ai-simulation/:path*", destination: "/dashboard", permanent: false },
      { source: "/soap/:path*", destination: "/dashboard", permanent: false },
      { source: "/faculty/cases", destination: "/faculty", permanent: false },
      { source: "/faculty/compare", destination: "/faculty", permanent: false },
      // The leaderboard is part of the Achievements page.
      { source: "/leaderboard", destination: "/achievements#leaderboard", permanent: false },
      // The addresses said "fcps" and "jcat" before; links shared then keep working.
      { source: "/landing-page/fcps", destination: "/landing-page/fcps-1", permanent: true },
      { source: "/landing-page/fcps/:path*", destination: "/landing-page/fcps-1/:path*", permanent: true },
      { source: "/landing-page/jcat", destination: "/landing-page/mdms-1", permanent: true },
      { source: "/landing-page/jcat/:path*", destination: "/landing-page/mdms-1/:path*", permanent: true },
      { source: "/landing-page-v1", destination: "/", permanent: false },
    ];
  },
  typescript: {
    // !! WARN !!
    // Dangerously allow production builds to successfully complete even if
    // your project has type errors.
    // !! WARN !!
    ignoreBuildErrors: true,
  },
  eslint: {
    // Warning: This allows production builds to successfully complete even if
    // your project has ESLint errors.
    ignoreDuringBuilds: false,
  },
  // Monorepo: Next detected yarn.lock at repo root (clinical-lab); align tracing with that root.
}

module.exports = nextConfig
