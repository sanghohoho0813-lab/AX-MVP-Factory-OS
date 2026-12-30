import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.worksteps-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/worksteps.test.ts', formats: ['es'], fileName: () => 'worksteps.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
