import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.askfacts-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/askFacts.selftest.ts', formats: ['es'], fileName: () => 'askfacts.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
