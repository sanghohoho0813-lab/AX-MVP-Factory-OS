#!/usr/bin/env node
/**
 * D-693 글꼴은 노토 산스 하나(2026-11-29 대표 "OS 에 있는 모든 글자") — 다른 글꼴이 다시 들어오지 않게 막는다.
 *
 * 화면 글자는 src/index.css 의 --font-sans · --font-mono(노토 산스 · 노토 산스 모노)를 물려받는다.
 * 화면 CSS 가 닿지 않는 곳(새 창 문서 · 그림 · 옛 도구)은 src/lib/notoFont.ts 의 NOTO_SANS · notoHtml · notoSvg 를 쓴다.
 * 그래서 소스 어디에도 다른 글꼴을 '먼저' 고르는 줄이 없어야 한다.
 *
 * 예외: 고객에게 만들어 주는 홈페이지 결과물(src/services/siteBuilder — 그 화면의 글꼴 고르기 · 명조 선택지)
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const SRC = join(ROOT, 'src')
const SKIP = [/src\/services\/siteBuilder\//, /__tests__/, /\.test\./]

/** 다른 글꼴 이름 · 다른 글꼴을 먼저 고르는 줄 */
const BANNED = [
  [/Pretendard/i, 'Pretendard'],
  [/\bSUIT\b/, 'SUIT'],
  [/BlinkMacSystemFont|-apple-system|Segoe UI/, '시스템 글꼴 먼저'],
  [/ui-monospace|\bMenlo\b|\bConsolas\b|Courier/, '다른 고정폭 글꼴'],
  [/font-?[fF]amily\s*[:=]\s*["'`]?\s*(?:monospace|serif|sans-serif|system-ui)\b/, '기본 글꼴 이름만'],
  [/(?<![\w-])font-serif(?![\w-])/, 'font-serif(명조)'],
]

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(tsx?|jsx?|css)$/.test(name) && !SKIP.some((r) => r.test(p))) out.push(p)
  }
  return out
}

const hits = []
for (const f of [...walk(SRC), join(ROOT, 'index.html')]) {
  readFileSync(f, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      for (const [re, why] of BANNED) if (re.test(line)) hits.push(`${relative(ROOT, f)}:${i + 1}  ${why}  ${line.trim().slice(0, 120)}`)
    })
}

const css = readFileSync(join(SRC, 'index.css'), 'utf8')

/* ── 노토가 가진 글자인가 — 노토 산스(한글) 조각 + 우리가 잘라 담은 기호 조각(index.css)의 unicode-range ── */
const ranges = []
const addRanges = (text) => {
  for (const m of text.matchAll(/unicode-range:\s*([^;]+);/g))
    for (const part of m[1].split(',')) {
      const [a, b] = part.trim().replace(/^U\+/i, '').split('-')
      ranges.push([parseInt(a, 16), parseInt(b ?? a, 16)])
    }
}
addRanges(readFileSync(join(ROOT, 'node_modules/@fontsource-variable/noto-sans-kr/index.css'), 'utf8'))
addRanges(css)
const covered = (cp) => ranges.some(([lo, hi]) => cp >= lo && cp <= hi)
/** 글자로 그리는 기호만 본다 — 한글 · 한자 · 자모(정규식 범위 글자) · 색 그림 이모지 · 이모지로 쓰라고 붙인 것(FE0F)은 뺀다 */
const skipCp = (cp) => cp < 0x80 || (cp >= 0x1100 && cp <= 0x11ff) || (cp >= 0x3000 && cp <= 0x9fff) || (cp >= 0xac00 && cp <= 0xd7ff) || cp >= 0xf900
const symbolHits = []
for (const f of walk(SRC).filter((p) => !p.endsWith('.css'))) {
  readFileSync(f, 'utf8')
    // 주석(/* … */ 여러 줄 · // 한 줄)은 화면에 안 나오니 뺀다 — 줄 번호는 그대로
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .forEach((raw, i) => {
      if (raw.trim().startsWith('//')) return
      const line = raw.replace(/\s\/\/\s.*$/, '')
      for (const m of line.matchAll(/(\P{M})(\uFE0F)?/gu)) {
        const ch = m[1]
        const cp = ch.codePointAt(0)
        if (m[2] || skipCp(cp) || /\p{Emoji_Presentation}/u.test(ch) || /[\u0600-\u06ff]/.test(ch)) continue
        if (!covered(cp)) symbolHits.push(`${relative(ROOT, f)}:${i + 1}  '${ch}' U+${cp.toString(16).toUpperCase()}`)
      }
    })
}
const sans = /--font-sans:\s*([^;]+);/.exec(css)?.[1] ?? ''
const mono = /--font-mono:\s*([^;]+);/.exec(css)?.[1] ?? ''
const checks = [
  ['다른 글꼴을 먼저 고르는 줄 0곳', hits.length === 0, hits.slice(0, 20).join('\n')],
  ['--font-sans 맨 앞 = 노토 산스(앱 글꼴)', /^"Noto Sans KR Variable"/.test(sans.trim()), sans],
  ['--font-mono 맨 앞 = 노토 산스 모노 · 다음 노토 산스', /^"Noto Sans Mono Variable",\s*"Noto Sans KR Variable"/.test(mono.trim()), mono],
  ['화면 글자 기호가 모두 노토에 있다(없는 기호는 scripts/make-symbol-fonts.sh 로 더한다)', symbolHits.length === 0, symbolHits.slice(0, 20).join('\n')],
  ['노토 글꼴 꾸러미를 불러온다(@import 둘)', css.includes('@import "@fontsource-variable/noto-sans-kr"') && css.includes('@import "@fontsource-variable/noto-sans-mono"'), ''],
]
let fail = 0
for (const [name, ok, detail] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n${detail}`}`)
  if (!ok) fail += 1
}
console.log(`\none-font: ${checks.length - fail} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
