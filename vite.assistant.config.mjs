import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.assistant-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/assistant.test.ts', formats: ['es'], fileName: () => 'assistant.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js', 'node:fs', 'node:path'] },
  },
})
