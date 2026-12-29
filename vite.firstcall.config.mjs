import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.firstcall-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/firstCall.test.ts', formats: ['es'], fileName: () => 'firstcall.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
