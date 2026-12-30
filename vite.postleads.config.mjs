import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.postleads-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/postLeads.test.ts', formats: ['es'], fileName: () => 'postLeads.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
