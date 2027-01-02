import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.workspan-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/workSpan.selftest.ts', formats: ['es'], fileName: () => 'workspan.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
