// Generate dependency-free PNG app icons with a centered K monogram.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const output = fileURLToPath(new URL("../public/icons/", import.meta.url));
mkdirSync(output, { recursive: true });

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function distanceToLine(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

function icon(size, filename) {
  const pixels = Buffer.alloc(size * (size * 3 + 1));
  const strokes = [[.36, .3, .36, .7], [.36, .52, .65, .3], [.4, .49, .67, .7]];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.min(...strokes.map((line) => distanceToLine(x / size, y / size, ...line)));
      const alpha = Math.max(0, Math.min(1, (.036 - distance) * size + .5));
      const offset = y * (size * 3 + 1) + 1 + x * 3;
      [24, 32, 38].forEach((background, channel) => {
        pixels[offset + channel] = Math.round(background * (1 - alpha) + [246, 224, 181][channel] * alpha);
      });
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  writeFileSync(output + filename, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(pixels)), chunk("IEND", Buffer.alloc(0)),
  ]));
}

for (const size of [16, 32, 48, 128, 180, 192, 256, 512]) icon(size, `pos-${size}.png`);
icon(512, "pos-maskable-512.png");

const frontend = fileURLToPath(new URL("../", import.meta.url));
const tauriIcons = fileURLToPath(new URL("../src-tauri/icons/", import.meta.url));
const appIcons = fileURLToPath(new URL("../app/", import.meta.url));
mkdirSync(tauriIcons, { recursive: true });
mkdirSync(appIcons, { recursive: true });
for (const [source, destination] of [
  [output + "pos-512.png", appIcons + "icon.png"],
  [output + "pos-180.png", appIcons + "apple-icon.png"],
  [output + "pos-32.png", tauriIcons + "32x32.png"],
  [output + "pos-128.png", tauriIcons + "128x128.png"],
  [output + "pos-256.png", tauriIcons + "128x128@2x.png"],
]) copyFileSync(source, destination);

const sizes = [16, 32, 48, 256];
const images = sizes.map((size) => readFileSync(output + `pos-${size}.png`));
const directory = Buffer.alloc(6 + sizes.length * 16);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
let offset = directory.length;
sizes.forEach((size, index) => {
  const entry = 6 + index * 16;
  directory[entry] = directory[entry + 1] = size === 256 ? 0 : size;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(images[index].length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += images[index].length;
});
const ico = Buffer.concat([directory, ...images]);
writeFileSync(frontend + "public/favicon.ico", ico);
writeFileSync(tauriIcons + "icon.ico", ico);
