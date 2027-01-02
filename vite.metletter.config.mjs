import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.metletter-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/metLetter.test.ts', formats: ['es'], fileName: () => 'metLetter.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
