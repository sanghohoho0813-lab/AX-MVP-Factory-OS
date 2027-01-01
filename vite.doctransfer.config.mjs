import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.doctransfer-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/docTransfer.test.ts', formats: ['es'], fileName: () => 'doctransfer.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
