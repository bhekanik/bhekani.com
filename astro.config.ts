import db from "@astrojs/db";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";
import sentry from "@sentry/astro";
import tailwindcss from "@tailwindcss/vite";
import expressiveCode from "astro-expressive-code";
import robotsTxt from "astro-robots-txt";
import { defineConfig } from "astro/config";
import svelte from "@astrojs/svelte";
const isProduction = process.env.NODE_ENV === "production" && process.env.VERIFY_OFFLINE !== "1";


// https://astro.build/config
export default defineConfig({
  site: "https://www.bhekani.com",
  output: "static",
  adapter: vercel(),
  vite: {
    ssr: { noExternal: ["@astrojs/db"] },
    resolve: {
      alias: process.argv.includes("--remote") ? [{ find: /^@libsql\/client$/, replacement: "@libsql/client/web" }] : [],
    },
    plugins: [tailwindcss() as any]
  },
  integrations: [sitemap(), robotsTxt({
    policy: [{ userAgent: '*', allow: '/llms.txt' }],
  }), expressiveCode({
    themes: ["github-light", "one-dark-pro"],
    themeCssSelector: (theme) => `.${theme.type}`,
    useDarkModeMediaQuery: false,
    defaultProps: {
      // Enable word wrap by default
      wrap: true
    }
  }), mdx(), sentry({
    enabled: isProduction,
    telemetry: false,
    sourceMapsUploadOptions: {
      project: "website",
      authToken: process.env.SENTRY_AUTH_TOKEN
    }
  }), db({ mode: "web" }), svelte()]
});
