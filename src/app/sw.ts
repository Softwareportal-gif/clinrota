import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkFirst, Serwist } from "serwist";
import { defaultCache } from "@serwist/next/worker";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // `defaultCache` covers static assets, fonts, and the RSC payload
    // fetches used by client-side navigation — but not the full HTML
    // document response for a hard navigation (page reload / freshly
    // opened tab). Without this entry, a page that has genuinely been
    // visited before still fails to reload with no network, because the
    // document itself was never cached anywhere. NetworkFirst keeps every
    // visit showing live data while online, and falls back to the last
    // successful response only when the network request fails (offline).
    //
    // No networkTimeoutSeconds: a slow answer (the database waking up after
    // a few idle minutes easily takes over 3 s) must not be swapped for the
    // saved copy. That copy can be from an older version of Praxxt, whose
    // script files the server no longer has, and the page then dies with
    // "This page couldn't load" (ChunkLoadError).
    {
      matcher: ({ request }) => request.mode === "navigate",
      handler: new NetworkFirst({
        cacheName: "pages",
      }),
    },
    ...defaultCache,
  ],
});

serwist.addEventListeners();

// Saved pages belong to the version of Praxxt that rendered them. When a
// new version's worker takes over, drop them: offline they would ask for
// script files that are gone, and online they are never needed.
const SAVED_PAGE_CACHES = ["pages", "pages-rsc", "pages-rsc-prefetch", "others"];
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all(SAVED_PAGE_CACHES.map((name) => caches.delete(name))));
});
