/**
 * Mise service worker.
 *
 * Scope is deliberately narrow. The valuable offline case is *reading a recipe
 * you already opened while standing in a kitchen with bad Wi-Fi* — not running
 * the whole app offline, which would mean reconciling writes and is a much
 * larger problem than it looks.
 *
 * Strategy:
 *   - Navigations: network-first, falling back to cache, then to /offline.
 *     Stale-while-revalidate on HTML would show yesterday's meal plan, which is
 *     worse than a spinner.
 *   - Static assets: cache-first. They're content-hashed, so they never go stale.
 *   - API and Server Action POSTs: never touched.
 */

const VERSION = "v1";
const SHELL_CACHE = `mise-shell-${VERSION}`;
const PAGE_CACHE = `mise-pages-${VERSION}`;
const ASSET_CACHE = `mise-assets-${VERSION}`;

const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.endsWith(VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache authenticated data endpoints or Next's data payloads.
  if (url.pathname.startsWith("/api/")) return;
  if (url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(PAGE_CACHE);
          cache.put(request, fresh.clone());
          return fresh;
        } catch {
          const cached = await caches.match(request);
          if (cached) return cached;
          return (await caches.match(OFFLINE_URL)) ?? Response.error();
        }
      })(),
    );
    return;
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:css|js|woff2?|png|jpe?g|svg|webp|avif)$/.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        try {
          const fresh = await fetch(request);
          if (fresh.ok) {
            const cache = await caches.open(ASSET_CACHE);
            cache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          return Response.error();
        }
      })(),
    );
  }
});
