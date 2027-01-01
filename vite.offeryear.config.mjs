import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.offeryear-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/offeryear.selftest.ts', formats: ['es'], fileName: () => 'offeryear.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
