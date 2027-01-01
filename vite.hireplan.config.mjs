import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.hireplan-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/hireplan.selftest.ts', formats: ['es'], fileName: () => 'hireplan.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
