import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.refer-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/referral.test.ts', formats: ['es'], fileName: () => 'refer.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
