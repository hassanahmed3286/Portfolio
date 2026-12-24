/**
 * Runs after `vite build` and finishes the site for search engines:
 *  - puts the home page's text, titles and structured data into index.html
 *  - builds the blog from content/blog/*.md (posts with `draft: true` are
 *    skipped unless SHOW_DRAFTS=1)
 *  - writes sitemap.xml, robots.txt and 404.html
 * The site's address lives in site.config.json and nowhere else.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { marked } from "marked";
import { createServer } from "vite";

const site = JSON.parse(readFileSync("site.config.json", "utf8"));
const url = site.url.replace(/\/$/, "");
const today = new Date().toISOString().slice(0, 10);
const esc = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const jsonLd = (data) =>
  `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    ...data,
  }).replace(/</g, "\\u003c")}</script>`;

const person = {
  "@type": "Person",
  "@id": `${url}/#person`,
  name: site.name,
  url: `${url}/`,
  jobTitle: site.jobTitle,
  sameAs: site.profiles,
};

const meta = ({ title, description, path, type = "website" }) => `
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${url}${path}" />
  <meta name="author" content="${esc(site.name)}" />
  <meta property="og:type" content="${type}" />
  <meta property="og:site_name" content="${esc(site.name)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url}${path}" />
  <meta property="og:image" content="${url}/og.jpg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${esc(site.name)}, ${esc(site.jobTitle)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="${site.twitter}" />`;

const icons = `
  <link rel="icon" href="/favicon.ico" sizes="48x48" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />`;

/* ── Home page ── */
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
  logLevel: "error",
  resolve: {
    // The moving text needs a browser; here its words are enough
    alias: { "react-fast-marquee": resolve("scripts/still-marquee.js") },
  },
});
const { render } = await vite.ssrLoadModule("/src/prerender.tsx");
const home = render();
await vite.close();

const index = readFileSync("dist/index.html", "utf8")
  .replace(
    /<title>.*?<\/title>/s,
    () =>
      meta({ ...site, path: "/" }).trim() +
      icons +
      jsonLd({
        "@graph": [
          {
            ...person,
            description: site.description,
            address: { "@type": "PostalAddress", addressLocality: "Islamabad", addressCountry: "PK" },
            alumniOf: { "@type": "CollegeOrUniversity", name: "International Islamic University Islamabad" },
          },
          { "@type": "WebSite", "@id": `${url}/#website`, url: `${url}/`, name: site.name, publisher: { "@id": person["@id"] } },
        ],
      })
  )
  .replace(
    '<div id="root"></div>',
    () =>
      `<div id="root">${home}</div>\n  <noscript><style>.loader{display:none}body{overflow:auto!important}</style></noscript>`
  );
if (!index.includes("<h1")) throw new Error("The home page text is missing");
writeFileSync("dist/index.html", index);

/* ── Blog ── */
const posts = readdirSync("content/blog")
  .filter((file) => file.endsWith(".md"))
  .map((file) => {
    const [, head, body] = readFileSync(`content/blog/${file}`, "utf8")
      .replace(/\r\n/g, "\n")
      .match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    const fields = Object.fromEntries(
      head.split("\n").map((line) => {
        const at = line.indexOf(":");
        return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
      })
    );
    return {
      ...fields,
      slug: file.replace(/\.md$/, ""),
      minutes: Math.max(1, Math.round(body.split(/\s+/).length / 200)),
      html: marked.parse(body),
    };
  })
  .filter((post) => post.draft !== "true" || process.env.SHOW_DRAFTS === "1")
  .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

const showDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const css = readFileSync("scripts/blog.css", "utf8");
const page = ({ head, body }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script>
    try {
      var theme = new URLSearchParams(location.search).get("theme") || localStorage.getItem("theme-choice");
      if (theme === "light") document.documentElement.dataset.theme = "light";
    } catch (e) {}
  </script>${head}${icons}
  <style>${css}</style>
</head>
<body>
  <header>
    <a class="logo" href="/">Ahmed</a>
    <nav aria-label="Main">
      <a href="/">Home</a>
      ${posts.length ? '<a href="/blog">Blog</a>' : ""}
      <a href="/Muhammad_Ahmed_Hassan_Resume.pdf">Resume</a>
    </nav>
  </header>
  <main>${body}</main>
  <footer>
    <p>Written and built by ${site.name}.</p>
    <p>${site.profiles
      .map((link) => {
        const name = { "github.com": "GitHub", "www.linkedin.com": "LinkedIn", "x.com": "X", "www.instagram.com": "Instagram" };
        return `<a href="${link}">${name[new URL(link).hostname]}</a>`;
      })
      .join(" ")}</p>
  </footer>
</body>
</html>
`;

const crumbs = (trail) => ({
  html: `<nav class="crumbs" aria-label="Breadcrumb">${trail
    .map(([name, path], i) =>
      i === trail.length - 1
        ? `<span aria-current="page">${esc(name)}</span>`
        : `<a href="${path}">${esc(name)}</a>`
    )
    .join('<span aria-hidden="true">/</span>')}</nav>`,
  data: jsonLd({
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: url + path,
    })),
  }),
});

const card = (post) => `<li><a href="/blog/${post.slug}">
      <h2>${esc(post.title)}</h2>
      <p>${esc(post.description)}</p>
      <time datetime="${post.date}">${showDate(post.date)}</time>
    </a></li>`;

const author = `<aside class="author">
    <h2>About the author</h2>
    <p><strong>${site.name}</strong> is a Full Stack &amp; AI Engineer in Islamabad, with 2+ years of experience building web, mobile and AI products for clients, and a Software Engineering degree from International Islamic University Islamabad.</p>
    <p><a href="/">See the projects and get in touch</a></p>
  </aside>`;

if (posts.length) {
  mkdirSync("dist/blog", { recursive: true });
  const trail = crumbs([["Home", "/"], ["Blog", "/blog"]]);
  writeFileSync(
    "dist/blog/index.html",
    page({
      head:
        meta({
          title: `Blog | ${site.name}`,
          description: "How I build AI tools, video software and full-stack apps: what each part does and why I chose it.",
          path: "/blog",
        }) + trail.data,
      body: `${trail.html}<h1>Blog</h1><p class="lead">How the things I build work, and why I made them that way.</p><ul class="posts">${posts.map(card).join("")}</ul>`,
    })
  );
  for (const post of posts) {
    const path = `/blog/${post.slug}`;
    const postTrail = crumbs([["Home", "/"], ["Blog", "/blog"], [post.title, path]]);
    const others = posts.filter((other) => other !== post).slice(0, 2);
    writeFileSync(
      `dist/blog/${post.slug}.html`,
      page({
        head:
          meta({ title: `${post.title} | M. Ahmed Hassan`, description: post.description, path, type: "article" }) +
          postTrail.data +
          jsonLd({
            "@type": "BlogPosting",
            headline: post.title,
            description: post.description,
            datePublished: post.date,
            dateModified: post.updated ?? post.date,
            image: `${url}/og.jpg`,
            mainEntityOfPage: url + path,
            author: person,
          }),
        body: `${postTrail.html}<article><h1>${esc(post.title)}</h1>
          <p class="byline">By <a href="/">${site.name}</a> on <time datetime="${post.date}">${showDate(post.date)}</time>, ${post.minutes} min read</p>
          ${post.html}</article>${author}${
            others.length ? `<section><h2>More posts</h2><ul class="posts small">${others.map(card).join("").replace(/h2>/g, "h3>")}</ul></section>` : ""
          }`,
      })
    );
  }
}

writeFileSync(
  "dist/404.html",
  page({
    head: `\n  <title>Page not found | ${esc(site.name)}</title>\n  <meta name="robots" content="noindex" />`,
    body: `<h1>This page doesn't exist</h1><p class="lead">The address may be old or mistyped.</p><p><a href="/">Go to the home page</a></p>`,
  })
);

/* ── Sitemap and robots ── */
const pages = [
  ["/", today],
  ...(posts.length ? [["/blog", posts[0].updated ?? posts[0].date]] : []),
  ...posts.map((post) => [`/blog/${post.slug}`, post.updated ?? post.date]),
];
writeFileSync(
  "dist/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([path, date]) => `  <url><loc>${url}${path}</loc><lastmod>${date}</lastmod></url>`).join("\n")}
</urlset>
`
);
writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap.xml\n`);
console.log(`Pages ready: home, ${posts.length} posts, 404, sitemap (${pages.length} addresses), robots`);
