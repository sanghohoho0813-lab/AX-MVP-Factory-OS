import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.peers-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/peers.selftest.ts', formats: ['es'], fileName: () => 'peers.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
