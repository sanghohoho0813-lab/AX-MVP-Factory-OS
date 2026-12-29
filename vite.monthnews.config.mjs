import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.monthnews-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/monthNews.test.ts', formats: ['es'], fileName: () => 'monthnews.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
