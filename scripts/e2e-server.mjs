// Builds and starts the app for Playwright using the .env.test environment.
// Real environment variables (and anything already in process.env) win over
// the file, matching Next.js behaviour.
import { readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync, spawn } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");

try {
  const file = readFileSync(path.join(root, ".env.test"), "utf8");
  for (const line of file.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
} catch {
  console.error(".env.test not found. Copy .env.test.example values first.");
  process.exit(1);
}

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  console.error(".env.test is missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  process.exit(1);
}

const build = spawnSync("npm", ["run", "build"], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
  shell: true,
});

if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

const server = spawn("npx", ["next", "start", "-p", "3100"], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
  shell: true,
});

server.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGTERM", () => server.kill());
process.on("SIGINT", () => server.kill());
