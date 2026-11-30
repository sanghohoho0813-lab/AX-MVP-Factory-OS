import { defineConfig } from 'vite'
// qa:growthconnect 가 화면 관문(rules.ts liveGate)을 DB 관문(growth_rule_blocks)과 같은 경우로 맞춰 보려고 따로 묶는다(시험용 · 앱 번들과 무관)
export default defineConfig({
  build: {
    outDir: '.growthparity-out',
    emptyOutDir: true,
    lib: { entry: './src/services/growth/rules.ts', formats: ['es'], fileName: () => 'rules.mjs' },
    minify: false,
    copyPublicDir: false,
    target: 'node20',
  },
})
