import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// Load an optional local .env without overriding environment variables supplied by the host.
const envFile = resolve(process.cwd(), ".env");
if (existsSync(envFile)) {
  for (const sourceLine of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = sourceLine.trim().replace(/^export\s+/, "");
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
