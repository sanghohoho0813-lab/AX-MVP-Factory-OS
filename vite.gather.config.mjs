import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.gather-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/clientGather.test.ts', formats: ['es'], fileName: () => 'gather.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
