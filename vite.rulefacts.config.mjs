import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.rulefacts-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/rulefacts.selftest.ts', formats: ['es'], fileName: () => 'rulefacts.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/, '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
