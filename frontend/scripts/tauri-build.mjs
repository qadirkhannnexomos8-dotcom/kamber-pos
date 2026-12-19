import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const args = ["build"];
// By default, embed the Vite build. An explicitly hosted app can be loaded instead.
if (process.env.NEXT_PUBLIC_APP_URL) {
  const url = new URL(process.env.NEXT_PUBLIC_APP_URL);
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("NEXT_PUBLIC_APP_URL must be an HTTP(S) URL.");
  args.push("--config", JSON.stringify({ build: { frontendDist: url.href, beforeBuildCommand: null } }));
}
args.push(...process.argv.slice(2));
const cli = fileURLToPath(new URL("../node_modules/@tauri-apps/cli/tauri.js", import.meta.url));
const result = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit", cwd: fileURLToPath(new URL("../", import.meta.url)) });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
