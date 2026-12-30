import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.review-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/clientReviews.test.ts', formats: ['es'], fileName: () => 'review.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
