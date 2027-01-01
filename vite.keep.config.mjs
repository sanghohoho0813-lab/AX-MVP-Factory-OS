import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.keep-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/keep.selftest.ts', formats: ['es'], fileName: () => 'keep.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
