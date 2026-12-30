import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.goout-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/goOut.test.ts', formats: ['es'], fileName: () => 'goOut.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
