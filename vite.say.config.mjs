import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.say-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/sayName.test.ts', formats: ['es'], fileName: () => 'say.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
