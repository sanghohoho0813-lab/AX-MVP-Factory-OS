import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.paid-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/paidLetter.test.ts', formats: ['es'], fileName: () => 'paidLetter.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['node:crypto', '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
