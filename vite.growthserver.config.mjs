import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.growthserver-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/growthServer.test.ts', formats: ['es'], fileName: () => 'growthserver.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js', 'node:fs', 'node:path'] },
  },
})
