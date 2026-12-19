import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

// Fingerprint each production shell so deployments refresh the service worker.
function pwaBuild() {
  let config;
  return {
    name: "kamber-pwa-build",
    apply: "build",
    configResolved(resolved) { config = resolved; },
    closeBundle() {
      const directory = resolve(config.root, config.build.outDir);
      const files = [];
      function collect(folder) {
        for (const entry of readdirSync(folder, { withFileTypes: true })) {
          const path = join(folder, entry.name);
          if (entry.isDirectory()) collect(path);
          else if (entry.name !== "sw.js" && !entry.name.endsWith(".map")) files.push(path);
        }
      }
      collect(directory);
      files.sort();
      const hash = createHash("sha256");
      const urls = files.map((file) => {
        const path = "/" + relative(directory, file).split(sep).join("/");
        hash.update(path);
        hash.update(readFileSync(file));
        return path;
      });
      const worker = join(directory, "sw.js");
      const source = readFileSync(worker, "utf8")
        .replace("__BUILD_VERSION__", hash.digest("hex").slice(0, 16))
        .replace('["__BUILD_ASSETS__"]', JSON.stringify(urls));
      writeFileSync(worker, source);
    },
  };
}

export default defineConfig({
  plugins: [react(), pwaBuild()],
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://localhost:5000", changeOrigin: true } },
  },
});
