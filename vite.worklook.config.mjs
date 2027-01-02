import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.worklook-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/workLook.selftest.ts', formats: ['es'], fileName: () => 'worklook.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
