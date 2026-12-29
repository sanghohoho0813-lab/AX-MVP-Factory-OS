import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.partaccept-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/partAccept.test.ts', formats: ['es'], fileName: () => 'partAccept.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
