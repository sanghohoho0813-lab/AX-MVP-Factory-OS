import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    outDir: '.kakao-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/kakao.test.ts', formats: ['es'], fileName: () => 'kakao.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'] },
  },
})
