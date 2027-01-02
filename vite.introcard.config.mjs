import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.introcard-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/introCard.test.ts', formats: ['es'], fileName: () => 'introCard.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['node:crypto', '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
