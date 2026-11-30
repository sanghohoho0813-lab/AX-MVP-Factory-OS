import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.growthnet-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/growthNetwork.test.ts', formats: ['es'], fileName: () => 'growthnet.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js', 'node:fs', 'node:path'] },
  },
})
