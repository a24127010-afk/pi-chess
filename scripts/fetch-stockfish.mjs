import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const version = "19.0.2";
const base = `https://cdn.jsdelivr.net/npm/stockfish@${version}`;
const output = join(process.cwd(), "public", "engine");
await mkdir(output, { recursive: true });

const assets = [
  ["bin/stockfish-19-lite-single.js", "stockfish-19-lite-single.js", 20000],
  ["bin/stockfish-19-lite-single.wasm", "stockfish-19-lite-single.wasm", 1000000],
  ["Copying.txt", "Copying.txt", 10000]
];

for (const [source, filename, minimumBytes] of assets) {
  const response = await fetch(`${base}/${source}`);
  if (!response.ok) throw new Error(`Could not download Stockfish asset ${source}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength < minimumBytes) throw new Error(`Stockfish asset ${source} is unexpectedly small (${bytes.byteLength} bytes)`);
  if (filename.endsWith(".wasm") && !(bytes[0] === 0 && bytes[1] === 97 && bytes[2] === 115 && bytes[3] === 109)) {
    throw new Error("Downloaded Stockfish WASM file has an invalid magic header");
  }
  await writeFile(join(output, filename), bytes);
  console.log(`Prepared public/engine/${filename} (${bytes.byteLength} bytes)`);
}
