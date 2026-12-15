#!/usr/bin/env node
/**
 * 베끼기 · 뜯어보기 막는 설정이 그대로 있는지(D-957) — 소스만 읽는다(빌드 없이 · test:all 안).
 * 빌드한 결과는 `npm run build` 끝의 qa:exposure 가 따로 잰다(소스 지도 · 파일 이름 · 결정 번호 · 내부 이름 · 비밀 키 꼴).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { chunkAlias } from './chunkAlias.mjs'

let fail = 0
const check = (label, ok, info) => {
  console.log(`${ok ? '✓' : '✗'} ${label}${ok || info === undefined ? '' : ` — ${JSON.stringify(info)}`}`)
  if (!ok) fail += 1
}
const read = (f) => readFileSync(f, 'utf8')

// ① 배포 머리말 — 남의 사이트가 OS 화면을 틀 안에 넣어 흉내 내지 못하게 · 파일 종류 속이기 0 · 주소 새는 것 줄이기
const vercel = JSON.parse(read('vercel.json'))
const headersOf = (source) => Object.fromEntries((vercel.headers.find((h) => h.source === source)?.headers ?? []).map((h) => [h.key, h.value]))
const all = headersOf('/(.*)')
const frame = headersOf('/((?!ask/).*)')
check('① 모든 주소: nosniff · Referrer-Policy · 권한(카메라 · 마이크는 이 사이트만 · 위치 0)', all['X-Content-Type-Options'] === 'nosniff' && all['Referrer-Policy'] === 'strict-origin-when-cross-origin' && /microphone=\(self\)/.test(all['Permissions-Policy'] ?? '') && /geolocation=\(\)/.test(all['Permissions-Policy'] ?? ''), all)
check(
  '① 상담 신청(/ask) 밖: 남의 사이트 틀 안에 못 넣음(X-Frame-Options · frame-ancestors) · object 0 · base 고정',
  frame['X-Frame-Options'] === 'SAMEORIGIN' && /frame-ancestors 'self'/.test(frame['Content-Security-Policy'] ?? '') && /object-src 'none'/.test(frame['Content-Security-Policy'] ?? '') && /base-uri 'self'/.test(frame['Content-Security-Policy'] ?? ''),
  frame,
)
check('① 스크립트를 막는 CSP 는 걸지 않음(화면이 멈추지 않게 — script-src · default-src 0)', !/script-src|default-src/.test(JSON.stringify(vercel.headers)))
// D-962 검색 엔진이 OS 화면 · 상담 신청 · 올리기 주소를 모아 두지 않게(약관 · 방침 · 환불 · 미리보기 그림은 빼고) — 링크 미리보기(카카오톡 · 문자)는 그대로(robots.txt 로 막지 않는다)
const robots = headersOf('/((?!terms|privacy|refund|og-image).*)')
check('① 검색 엔진 색인 막기(X-Robots-Tag noindex · nofollow · noarchive) — 약관 · 방침 · 환불 · 미리보기 그림은 빼고', /noindex/.test(robots['X-Robots-Tag'] ?? '') && /nofollow/.test(robots['X-Robots-Tag'] ?? '') && /noarchive/.test(robots['X-Robots-Tag'] ?? ''), robots)

// ② 빌드 설정 — 소스 지도 0 · 조각 이름 별명 · 배포 index.html 주석 빼기 · 빌드 끝 노출 검사
const vite = read('vite.config.ts')
check('② 소스 지도 끔(sourcemap: false)', /sourcemap:\s*false/.test(vite))
check('② 조각 · 첫 조각 이름은 별명(chunkAlias)', /entryFileNames:[^\n]*chunkAlias\(c\.name\)/.test(vite) && /chunkFileNames:[^\n]*chunkAlias\(c\.name\)/.test(vite) && /assetFileNames:/.test(vite))
check('② 배포 index.html 의 개발 메모를 뺌(stripHtmlNotes)', /plugins:\s*\[[^\]]*stripHtmlNotes\(\)/.test(vite))
check('② npm run build 끝에 노출 검사(qa-exposure)', /"build":\s*"[^"]*vite build && node scripts\/qa-exposure\.mjs"/.test(read('package.json')))
check('② 별명은 늘 같고(배포마다 같은 이름) 8글자 소문자 · 숫자', chunkAlias('AppShell') === chunkAlias('AppShell') && /^[a-z0-9]{8}$/.test(chunkAlias('TodayCommandCenterPage')) && chunkAlias('index') !== 'index')

// ③ 내부 출처는 화면 묶음 밖 — 도구목록에 origin 칸 0 · 앱 코드는 toolOrigins 를 들여오지 않음
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
const appFiles = walk('src').filter((p) => /\.(ts|tsx)$/.test(p) && !p.includes('__tests__'))
check('③ 도구목록(toolRegistry)에 원본 저장소 칸(origin) 0', !/^\s+origin:/m.test(read('src/config/toolRegistry.ts')))
check('③ 앱 코드가 toolOrigins 를 들여오지 않음(시험 · 기록만)', appFiles.filter((p) => !p.endsWith('toolOrigins.ts') && /from ['"][./]+(?:config\/)?toolOrigins['"]/.test(read(p))).length === 0)

// ④ 그대로 복사돼 나가는 public 스크립트에 내부 결정 번호 0
const pub = walk('public').filter((p) => /\.(js|html|json|webmanifest|txt)$/.test(p))
const pubBad = pub.filter((p) => /(?<![\w-])D-\d{3}(?!\d)/.test(read(p)))
check('④ public 의 스크립트 · 문서에 내부 결정 번호 0', pubBad.length === 0, pubBad)

console.log(fail === 0 ? '\n통과 — 베끼기 막는 설정 그대로' : `\n실패 ${fail}`)
process.exit(fail === 0 ? 0 : 1)
