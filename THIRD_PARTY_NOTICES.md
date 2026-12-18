# Third-party notices

## Stockfish.js 19.0.2

Pi Chess bundles the unmodified Stockfish.js 19.0.2 lite single-threaded WebAssembly engine in `public/engine/`.

- Upstream: https://github.com/nmrugg/stockfish.js
- Package: https://www.npmjs.com/package/stockfish
- License: GNU General Public License v3.0 (GPL-3.0)
- Full license text: `public/engine/Copying.txt`

The engine JavaScript and WebAssembly files are downloaded from the pinned npm package during `npm run prepare:engine` / `npm run build`. They are not modified by Pi Chess. The build fails if an asset cannot be fetched or does not pass basic size / WASM-header checks.

Stockfish is a trademark of its respective owners. Pi Chess is an independent project and is not affiliated with the Stockfish project.
