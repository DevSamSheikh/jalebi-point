import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { createSerwistRoute } from "@serwist/turbopack";

// Static app pages served from the precache so the installed PWA opens fully
// offline. They are prerendered shells; all data comes from IndexedDB.
const APP_PAGES = [
  "/generate-token",
  "/orders",
  "/revenue",
  "/closing",
  "/products",
  "/settings",
];

// A fresh revision per build makes browsers pick up the new service worker.
function resolveRevision() {
  try {
    const buildId = fs
      .readFileSync(path.join(process.cwd(), ".next", "BUILD_ID"), "utf-8")
      .trim();

    if (buildId) {
      return buildId;
    }
  } catch {
    // Fall through to the git hash.
  }

  const head = spawnSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf-8",
  }).stdout?.trim();

  return head || crypto.randomUUID();
}

const revision = resolveRevision();

export const {
  dynamic,
  dynamicParams,
  revalidate,
  generateStaticParams,
  GET,
} = createSerwistRoute({
  swSrc: "app/sw.ts",
  // ".next/static/**/*" also covers the self-hosted font files in
  // ".next/static/media" that the default patterns miss.
  globPatterns: [".next/static/**/*", "public/**/*"],
  additionalPrecacheEntries: [
    // "/offline.html" is intentionally absent: "public/**/*" already
    // precaches it, and a second entry with a different revision makes the
    // service worker fail to install (add-to-cache-list-conflicting-entries).
    { url: "/manifest.webmanifest", revision },
    ...APP_PAGES.map((url) => ({ url, revision })),
  ],
  useNativeEsbuild: true,
});
