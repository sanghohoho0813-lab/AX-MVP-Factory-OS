import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.savesafe-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/saveSafe.test.ts', formats: ['es'], fileName: () => 'savesafe.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
