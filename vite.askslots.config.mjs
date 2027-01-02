import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.askslots-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/askSlots.test.ts', formats: ['es'], fileName: () => 'askSlots.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['node:crypto', '@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
