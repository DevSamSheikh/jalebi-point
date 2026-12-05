import fs from "node:fs";
import path from "node:path";

const roots = ["app", "components"];
const CONTROL = /(?:^|[\s"'`])(?:h-10|h-11|h-12|min-h-11|min-h-16|size-9|size-10|size-11|size-12)(?=[\s"'`])/;
const counts = { surfaces: 0, controls: 0, padding: 0, files: 0 };

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      yield* walk(full);
    } else if (entry.name.endsWith(".tsx")) {
      yield full;
    }
  }
}

for (const root of roots) {
  for (const file of walk(root)) {
    if (file.includes(`${path.sep}ui${path.sep}`)) {
      continue;
    }

    const original = fs.readFileSync(file, "utf8");
    const lines = original.split("\n");
    let changed = false;

    const next = lines.map((line) => {
      let out = line
        .replaceAll("rounded-t-3xl", "rounded-t-xl")
        .replaceAll("rounded-t-2xl", "rounded-t-xl")
        .replaceAll("rounded-b-3xl", "rounded-b-xl")
        .replaceAll("rounded-b-2xl", "rounded-b-xl")
        .replaceAll("rounded-3xl", "rounded-xl")
        .replaceAll("rounded-2xl", "rounded-xl");

      if (out !== line) {
        counts.surfaces += 1;
        changed = true;
      }

      if (CONTROL.test(out) && out.includes("rounded-xl")) {
        const before = out;
        out = out.replaceAll("rounded-xl", "rounded-lg");
        if (out !== before) {
          counts.controls += 1;
          changed = true;
        }
      }

      if (CONTROL.test(out) && out.includes("px-5")) {
        out = out.replaceAll("px-5", "px-4");
        counts.padding += 1;
        changed = true;
      }

      return out;
    });

    if (changed) {
      fs.writeFileSync(file, next.join("\n"));
      counts.files += 1;
    }
  }
}

console.log(counts);
