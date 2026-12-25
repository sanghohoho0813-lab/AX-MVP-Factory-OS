import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.appt-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/apptResult.test.ts', formats: ['es'], fileName: () => 'appt.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
