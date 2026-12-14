// The web build draws with Skia's CanvasKit; it is served from /canvaskit.wasm.
const fs = require('fs');
const path = require('path');

try {
  const src = require.resolve('canvaskit-wasm/bin/full/canvaskit.wasm');
  fs.mkdirSync(path.join(__dirname, '..', 'public'), { recursive: true });
  fs.copyFileSync(src, path.join(__dirname, '..', 'public', 'canvaskit.wasm'));
} catch (e) {
  console.warn('canvaskit.wasm not copied (only needed for the web build):', e.message);
}
