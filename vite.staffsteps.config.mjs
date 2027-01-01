import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.staffsteps-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/staffsteps.selftest.ts', formats: ['es'], fileName: () => 'staffsteps.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
