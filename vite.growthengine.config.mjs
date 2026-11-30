import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.growthengine-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/growthEngine.test.ts', formats: ['es'], fileName: () => 'growthengine.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js', 'node:fs', 'node:path'] },
  },
})
