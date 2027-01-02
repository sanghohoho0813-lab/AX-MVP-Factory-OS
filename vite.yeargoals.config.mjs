import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.yeargoals-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/yearGoals.selftest.ts', formats: ['es'], fileName: () => 'yeargoals.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
