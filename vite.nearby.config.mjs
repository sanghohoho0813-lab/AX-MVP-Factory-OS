import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.nearby-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/nearby.selftest.ts', formats: ['es'], fileName: () => 'nearby.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
