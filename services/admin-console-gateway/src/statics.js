import { readFileSync } from "node:fs";

// The console's static assets, packaged with the gateway function and
// served by the gateway itself: the console lives at /admin on the
// main domain (solve-lang.com/admin — the CRS way), the page and its
// data API share one AWS origin, and publishing rides the normal AWS
// gateway deploy — no subdomain and no separate static host in the
// path. gateway.js mounts these assets under /admin; the keys below
// are the asset paths relative to that mount. The files under
// ./static/ are byte-identical copies of admin-console-static/ (the
// reviewed source of the console UI); refresh them from there
// whenever the console changes.
//
// Bodies are read once at module load (cold start). Serving carries
// the same hardening headers the retired edge worker applied.

const STATIC_CSP = "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

const FILES = {
  "index.html": "text/html; charset=utf-8",
  "app.js": "text/javascript; charset=utf-8",
  "config.js": "text/javascript; charset=utf-8",
  "styles.css": "text/css; charset=utf-8",
};

const PATHS = {
  "/": "index.html",
  "/index.html": "index.html",
  "/app.js": "app.js",
  "/config.js": "config.js",
  "/styles.css": "styles.css",
};

const bodies = {};
for (const file of Object.keys(FILES)) {
  bodies[file] = readFileSync(new URL(`./static/${file}`, import.meta.url), "utf8");
}

export function isStaticPath(path) {
  return Object.prototype.hasOwnProperty.call(PATHS, path);
}

// Returns the Lambda proxy response for a static path, or null when
// the path is not a reviewed static asset. Statics are public by
// design: the login page must load before any session exists. Every
// data route keeps its session lock in gateway.js — nothing here is
// reachable with data, only the page shell and its assets.
export function serveStaticAsset(path, method) {
  const file = PATHS[path];
  if (!file) return null;
  return {
    statusCode: 200,
    headers: {
      "content-type": FILES[file],
      "cache-control": "no-store",
      "content-security-policy": STATIC_CSP,
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "x-robots-tag": "noindex, nofollow, noarchive",
    },
    body: method === "HEAD" ? "" : bodies[file],
  };
}
