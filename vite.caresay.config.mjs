import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.caresay-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/careSay.test.ts', formats: ['es'], fileName: () => 'careSay.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
