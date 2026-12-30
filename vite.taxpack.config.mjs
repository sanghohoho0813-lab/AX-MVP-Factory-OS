import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.taxpack-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/taxPack.test.ts', formats: ['es'], fileName: () => 'taxPack.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
