import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.handed-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/handed.selftest.ts', formats: ['es'], fileName: () => 'handed.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
