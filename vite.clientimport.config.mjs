import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.clientimport-out',
    emptyOutDir: true,
    lib: { entry: { clientimport: './src/services/__tests__/clientImport.test.ts', save: './src/services/__tests__/clientImportSave.test.ts' }, formats: ['es'], fileName: (_f, name) => `${name}.mjs` },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
