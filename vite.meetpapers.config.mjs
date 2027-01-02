import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.meetpapers-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/meetPapers.test.ts', formats: ['es'], fileName: () => 'meetPapers.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['node:crypto', '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
