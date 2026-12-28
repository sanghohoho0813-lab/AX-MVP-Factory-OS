import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.offer-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/offerSheet.test.ts', formats: ['es'], fileName: () => 'offer.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
