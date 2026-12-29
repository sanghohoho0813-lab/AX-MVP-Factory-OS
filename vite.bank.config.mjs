import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.bank-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/bankStatement.test.ts', formats: ['es'], fileName: () => 'bank.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
