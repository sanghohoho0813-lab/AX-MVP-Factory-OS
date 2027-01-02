import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.answers-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/myAnswers.selftest.ts', formats: ['es'], fileName: () => 'answers.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
