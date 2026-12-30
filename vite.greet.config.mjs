import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.greet-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/greeting.test.ts', formats: ['es'], fileName: () => 'greeting.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
