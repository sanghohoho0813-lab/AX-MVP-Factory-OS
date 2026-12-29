import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.monthlyfee-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/monthlyFee.test.ts', formats: ['es'], fileName: () => 'monthlyfee.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
