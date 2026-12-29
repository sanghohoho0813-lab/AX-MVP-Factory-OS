import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.contractwork-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/contractWork.test.ts', formats: ['es'], fileName: () => 'contractwork.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
