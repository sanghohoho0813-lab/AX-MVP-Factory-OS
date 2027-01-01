import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.agm-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/agm.selftest.ts', formats: ['es'], fileName: () => 'agm.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
