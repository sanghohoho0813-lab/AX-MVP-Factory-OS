import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.saleslook-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/saleslook.selftest.ts', formats: ['es'], fileName: () => 'saleslook.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
