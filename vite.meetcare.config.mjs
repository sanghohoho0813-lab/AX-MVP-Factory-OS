import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.meetcare-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/meetcare.selftest.ts', formats: ['es'], fileName: () => 'meetcare.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
