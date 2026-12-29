import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const FAKE = fileURLToPath(new URL('./src/services/__tests__/fakeSupabase.ts', import.meta.url))
export default defineConfig({
  plugins: [
    {
      name: 'fake-cloud',
      enforce: 'pre',
      resolveId: (source) => (/lib\/supabase\/client$|data\/dataMode$/.test(source) ? FAKE : null),
    },
  ],
  build: {
    outDir: '.savesafedb-out',
    emptyOutDir: true,
    lib: { entry: './src/services/__tests__/saveSafeDb.test.ts', formats: ['es'], fileName: () => 'savesafedb.mjs' },
    minify: false,
    target: 'node20',
    rollupOptions: { external: ['@supabase/supabase-js', 'pdfjs-dist', 'tesseract.js'], output: { codeSplitting: false } },
  },
})
