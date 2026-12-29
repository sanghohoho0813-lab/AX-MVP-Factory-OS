import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.again-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/recontact.test.ts', formats: ['es'], fileName: () => 'again.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
