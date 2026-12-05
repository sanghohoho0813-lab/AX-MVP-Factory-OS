import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.billing-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/billing.test.ts', formats: ['es'], fileName: () => 'billing.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js', 'node:fs', 'node:path'] },
  },
})
