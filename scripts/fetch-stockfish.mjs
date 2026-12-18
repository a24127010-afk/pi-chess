import { copyFile, mkdir, stat } from "node:fs/promises";
import { join } from "node:path";

const packageRoot = join(process.cwd(), "node_modules", "stockfish");
const sourceRoot = join(packageRoot, "bin");
const output = join(process.cwd(), "public", "engine");
await mkdir(output, { recursive: true });

const assets = [
  ["stockfish-19-lite-single.js", 20000],
  ["stockfish-19-lite-single.wasm", 1000000],
  ["Copying.txt", 10000]
];

for (const [filename, minimumBytes] of assets) {
  const source = filename === "Copying.txt" ? join(packageRoot, filename) : join(sourceRoot, filename);
  const destination = join(output, filename);
  const details = await stat(source).catch(() => null);
  if (!details || details.size < minimumBytes) {
    throw new Error(`Stockfish package asset is missing or unexpectedly small: ${source}`);
  }
  await copyFile(source, destination);
  if (filename.endsWith(".wasm")) {
    const { readFile } = await import("node:fs/promises");
    const bytes = await readFile(destination);
    if (bytes[0] !== 0 || bytes[1] !== 97 || bytes[2] !== 115 || bytes[3] !== 109) {
      throw new Error("Stockfish WASM file has an invalid magic header");
    }
  }
  console.log(`Prepared public/engine/${filename} (${details.size} bytes)`);
}
