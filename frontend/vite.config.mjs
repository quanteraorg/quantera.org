import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, minifySync } from 'vite';

// Builds src/main.ts into public/assets/modules.js (one ES module, no hashing so index.html can reference it).
// public/ itself stays a plain static folder: Vite does not copy or clear it.
// public/app.js (the older code, a plain script) is only shrunk, into public/assets/app.js. Its top-level names are kept,
// because the modules use them.
export default defineConfig({
  publicDir: false,
  plugins: [{
    name: 'shrink-app-js',
    closeBundle() {
      const src = readFileSync('public/app.js', 'utf8');
      const r = minifySync('app.js', src, { module: false, compress: false, mangle: { toplevel: false }, codegen: { removeWhitespace: true }, sourcemap: true });
      if (r.errors?.length) throw new Error('app.js: ' + r.errors.map(e => e.message).join('; '));
      writeFileSync('public/assets/app.js', r.code + '\n//# sourceMappingURL=app.js.map');
      if (r.map) writeFileSync('public/assets/app.js.map', typeof r.map === 'string' ? r.map : JSON.stringify(r.map));
    },
  }],
  build: {
    outDir: 'public/assets',
    emptyOutDir: true,
    target: 'es2020',
    sourcemap: true,
    lib: { entry: 'src/main.ts', formats: ['es'], fileName: () => 'modules.js' },
  },
});
