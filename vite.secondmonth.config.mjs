import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.secondmonth-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/secondMonth.test.ts', formats: ['es'], fileName: () => 'secondMonth.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
