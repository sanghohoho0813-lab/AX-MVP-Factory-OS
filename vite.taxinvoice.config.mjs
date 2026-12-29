import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.taxinvoice-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/taxInvoice.test.ts', formats: ['es'], fileName: () => 'taxinvoice.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
