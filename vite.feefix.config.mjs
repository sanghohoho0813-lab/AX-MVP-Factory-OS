import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.feefix-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/feefix.test.ts', formats: ['es'], fileName: () => 'feefix.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
