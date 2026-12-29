import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.talkappt-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/talkAppt.test.ts', formats: ['es'], fileName: () => 'talkappt.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
