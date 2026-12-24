import { readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const posts = readdirSync("content/blog").filter((f) => f.endsWith(".md"));
// The Blog link only appears once at least one post is published
const hasBlog =
  process.env.SHOW_DRAFTS === "1" ||
  posts.some(
    (f) => !/^draft: true$/m.test(readFileSync(`content/blog/${f}`, "utf8"))
  );

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  define: { __HAS_BLOG__: JSON.stringify(posts.length > 0 && hasBlog) },
  // Lets scripts/build-pages.mjs draw the page's text without a browser
  ssr: { noExternal: ["gsap"] },
});
