import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
// 중앙 엔진 서버 실행 묶음(3단계) — 서버 함수(api/growth-engine.js)가 부르는 파일 하나(api/_growth/engine.gen.mjs).
// 화면과 같은 판정 함수를 그대로 묶는다. 화면 훅(react) · 브라우저 DB 연결은 빈 것으로 바꾸고, 환경 값(import.meta.env)은 넣지 않는다.
// 묶은 뒤 scripts/build-growth-engine.mjs 가 검사한다(키 · 주소 · react · supabase 0).
const stub = (f) => fileURLToPath(new URL(`./scripts/growth-engine-stubs/${f}`, import.meta.url))
export default defineConfig({
  mode: 'production',
  envDir: fileURLToPath(new URL('./scripts/growth-engine-stubs', import.meta.url)),
  define: { 'import.meta.env': JSON.stringify({ MODE: 'production', DEV: false, PROD: true, SSR: true, BASE_URL: '/' }) },
  resolve: {
    alias: [
      { find: /^react$/, replacement: stub('react.mjs') },
      { find: /^.*\/lib\/supabase\/client(\.ts)?$/, replacement: stub('supabaseClient.mjs') },
    ],
  },
  build: {
    outDir: '.growthserverengine-out',
    emptyOutDir: true,
    lib: { entry: './src/services/growth/serverEngine.ts', formats: ['es'], fileName: () => 'engine.mjs' },
    minify: true,
    copyPublicDir: false,
    target: 'node20',
  },
})
