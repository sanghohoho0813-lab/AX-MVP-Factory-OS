#!/usr/bin/env node
/**
 * 배포본 노출 검사(D-957) — 빌드한 폴더를 남이 뜯어봤을 때 내부 구조가 드러나는 것이 없는지 잰다.
 *
 *   npm run build && npm run qa:exposure            (dist)
 *   node scripts/qa-exposure.mjs dist-qa-pilot       (다른 빌드 폴더)
 *
 * 파일만 읽는다(브라우저 0). 하나라도 걸리면 실패(종료 코드 1).
 *  ① 원본 소스 지도(.map · sourceMappingURL) 0
 *  ② 스크립트 · 스타일 파일 이름에 모듈 · 화면 이름 0 — 별명(8글자 소문자 · 숫자) + 해시만
 *  ③ 화면 글에 내부 결정 번호(D-123) 0
 *  ④ 내부 저장소 이름 · 참고한 외부 사이트 이름 0
 *  ⑤ 비밀 키 꼴 0 — sb_secret_ · service_role 토큰 · AI 회사 키
 *  ⑥ 실행 기록(console.log) 에 앱이 남긴 줄 — 라이브러리 것은 센다(실패 아님)
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] ?? 'dist'
if (!existsSync(join(root, 'assets'))) {
  console.error(`폴더가 없습니다: ${root}/assets — 먼저 빌드하세요(npm run build).`)
  process.exit(1)
}

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
const all = walk(root)
const code = all.filter((p) => /\.(js|mjs|css|html)$/.test(p))
const text = Object.fromEntries(code.map((p) => [p, readFileSync(p, 'utf8')]))
const results = []
const check = (label, bad) => {
  results.push({ label, bad })
  console.log(`${bad.length === 0 ? '✓' : '✗'} ${label}${bad.length ? ` — ${bad.length}건` : ''}`)
  for (const b of bad.slice(0, 8)) console.log(`    ${b}`)
}

// ① 원본 소스 지도
check(
  '① 원본 소스 지도 0(.map 파일 · sourceMappingURL)',
  [
    ...all.filter((p) => p.endsWith('.map')),
    ...code.filter((p) => /[#@]\s*sourceMappingURL=/.test(text[p]) && !/pdf\.worker/.test(p)).map((p) => `${p} 안 sourceMappingURL`),
  ],
)

// ② 파일 이름 — 우리 스크립트 · 스타일은 별명만. 외부에서 받은 pdf 일꾼(이름 그대로 두는 파일)만 예외
const ALIAS = /^[a-z0-9]{8}-[\w-]{8}\.(js|css)$/
check(
  '② 스크립트 · 스타일 파일 이름은 별명만(모듈 · 화면 이름 0)',
  readdirSync(join(root, 'assets'))
    .filter((f) => /\.(js|css)$/.test(f))
    .filter((f) => !ALIAS.test(f)),
)

// ③ 내부 결정 번호 — 화면 글 · 지시문에 'D-123' 꼴이 남지 않게(코드 주석은 빌드 때 빠진다)
const D_NUM = /(?<![\w-])D-\d{3}(?!\d)/g
check(
  '③ 내부 결정 번호(D-123) 0',
  code.flatMap((p) => [...text[p].matchAll(D_NUM)].map((m) => `${p.replace(`${root}/`, '')} · …${text[p].slice(Math.max(0, m.index - 30), m.index + 20).replace(/\s+/g, ' ')}…`)),
)

// ④ 내부 저장소 이름 · 참고한 외부 사이트(도구 출처는 src/config/toolOrigins.ts — 앱이 들여오지 않는다)
//   'corp-consult-sales-os-v1' 은 예전 연구소 도구가 브라우저에 저장해 둔 자리 이름 — 바꾸면 그 자료를 못 읽는다(D-315 와 같은 까닭) · 그 한 꼴만 빼고 잡는다
const INTERNAL = [/corp-consult-sales-os(?!-v1\b)/, 'policy-funding-os', 'startup-tax-checker', 'cretop-engine', 'kind-cori', 'git-test', '식스샵', '기업지원단 배포 HTML', 'MIRAE 기업인증 Core']
check(
  '④ 내부 저장소 · 참고한 외부 사이트 이름 0',
  code.flatMap((p) => INTERNAL.filter((w) => (typeof w === 'string' ? text[p].includes(w) : w.test(text[p]))).map((w) => `${p.replace(`${root}/`, '')} · ${w}`)),
)

// ⑤ 비밀 키 꼴 — 안내 글('service_role 키는 넣지 마세요')은 키가 아니다. 키처럼 생긴 값만 잡는다
const KEY_FORMS = [
  ['Supabase 비밀 키', /sb_secret_[A-Za-z0-9_-]{16,}/g],
  ['Google AI 키', /AIza[0-9A-Za-z_-]{35}/g],
  ['OpenAI 키', /sk-(?:proj-)?[A-Za-z0-9_-]{32,}/g],
  ['Anthropic 키', /sk-ant-[A-Za-z0-9_-]{24,}/g],
]
const jwtRole = (tok) => {
  try {
    const body = tok.split('.')[1]
    return JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))?.role ?? null
  } catch {
    return null
  }
}
check('⑤ 비밀 키 꼴 0(sb_secret_ · service_role 토큰 · AI 회사 키)', [
  ...code.flatMap((p) => KEY_FORMS.flatMap(([name, re]) => [...text[p].matchAll(re)].map((m) => `${p.replace(`${root}/`, '')} · ${name} ${m[0].slice(0, 10)}…`))),
  ...code.flatMap((p) =>
    [...text[p].matchAll(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g)]
      .filter((m) => jwtRole(m[0]) === 'service_role')
      .map(() => `${p.replace(`${root}/`, '')} · service_role 토큰`),
  ),
])

// ⑥ 실행 기록 — 실패로 치지 않는다(라이브러리가 남기는 것이 대부분). 앱 쪽 줄이 늘었는지 볼 때 쓴다
const logs = code.reduce((n, p) => n + (text[p].match(/console\.(log|debug|info)\(/g)?.length ?? 0), 0)
console.log(`· 실행 기록 줄(console.log · debug · info) ${logs}개 — 대부분 라이브러리(참고만)`)

const failed = results.filter((r) => r.bad.length > 0)
console.log(failed.length === 0 ? `\n통과 — ${results.length}가지 모두 0(${code.length}개 파일)` : `\n실패 — ${failed.length}가지`)
process.exit(failed.length === 0 ? 0 : 1)
