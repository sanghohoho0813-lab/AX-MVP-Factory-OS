import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.bill-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/billPaper.selftest.ts', formats: ['es'], fileName: () => 'bill.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
