#!/usr/bin/env node
/**
 * 중앙 엔진 서버 묶음 만들기 · 맞춰 보기(3단계).
 *
 *   node scripts/build-growth-engine.mjs          → api/_growth/engine.gen.mjs 를 새로 쓴다
 *   node scripts/build-growth-engine.mjs --check  → 다시 묶어 지금 파일과 한 글자씩 같은지만 본다(다르면 실패 · 쓰기 0)
 *
 * 화면과 같은 판정 함수(src/services/growth/serverEngine.ts 와 그 아래)를 하나로 묶는다. 묶은 글에
 * 키 · DB 주소 · 화면 훅(react) · 브라우저 DB 연결(supabase)이 들어 있으면 실패한다(서버 함수 · 저장소에 비밀값 0).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const OUT = 'api/_growth/engine.gen.mjs'
const check = process.argv.includes('--check')

execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '-c', 'vite.growthserverengine.config.mjs', '--logLevel', 'error'], { stdio: 'inherit' })
const body = readFileSync('.growthserverengine-out/engine.mjs', 'utf8')

const FORBIDDEN = [
  [/VITE_[A-Z_]+/, '환경 값 이름'],
  [/https:\/\/[a-z0-9-]+\.supabase\.(co|in)/i, 'DB 주소'],
  [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/, '토큰 모양 글'],
  [/sb_(secret|publishable)_/, 'DB 키 모양 글'],
  [/service_role/, 'service_role'],
  [/react\.production|@supabase\/supabase-js|from"react"|from "react"/, '화면 훅 · 브라우저 DB 연결'],
]
const bad = FORBIDDEN.filter(([re]) => re.test(body)).map(([, name]) => name)
if (bad.length) {
  console.error(`실패 — 묶은 글에 들어가면 안 되는 것: ${bad.join(', ')}`)
  process.exit(1)
}

const header =
  '// 자동 생성 파일 — 고치지 말 것. node scripts/build-growth-engine.mjs 로 다시 만든다(--check 로 원본과 같은지 확인).\n' +
  '// 중앙 엔진 서버 실행 묶음: src/services/growth/serverEngine.ts(화면과 같은 판정 함수 · 저장 0 · AI 호출 0).\n'
const next = header + body

if (check) {
  const cur = existsSync(OUT) ? readFileSync(OUT, 'utf8') : ''
  if (cur !== next) {
    console.error(`실패 — ${OUT} 이 원본과 다릅니다. node scripts/build-growth-engine.mjs 로 다시 만들어 함께 올려 주세요.`)
    process.exit(1)
  }
  console.log(`통과 — ${OUT} 이 원본과 같습니다(${(next.length / 1024).toFixed(0)}KB).`)
} else {
  writeFileSync(OUT, next)
  console.log(`썼습니다 — ${OUT} (${(next.length / 1024).toFixed(0)}KB)`)
}
