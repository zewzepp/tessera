import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: {
    target: 'es2022', chunkSizeWarningLimit: 6000, modulePreload: false, cssCodeSplit: false,
    // cubing.js's search worker must never import the app bundle (it has no `document`)
    rollupOptions: { output: { manualChunks: (id) => (id.includes('/cubing/dist/lib/cubing/chunks/') ? 'cb-' + id.split('/').pop().replace('.js', '') : undefined) } },
  },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['cubing'] },
});
