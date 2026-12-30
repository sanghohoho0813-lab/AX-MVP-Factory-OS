import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.refund-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/refund.test.ts', formats: ['es'], fileName: () => 'refund.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
