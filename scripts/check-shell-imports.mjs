#!/usr/bin/env node
/**
 * 앱 뼈대(로그인 · 메뉴 · 머리줄)가 무거운 파일을 끌어오지 않는지 — 어느 화면을 열든 꼭 받는 양이라, 한 줄 잘못 들여오면 모든 화면이 느려진다.
 * 소스의 import 를 따라가 아래 파일에 닿으면 그 길을 보이고 실패한다(글 꼴 · 타입만 들여오는 것 · 누를 때 받는 import() 는 세지 않는다).
 *
 * 겪은 일: 저장할 때 쓰는 짧은 함수 하나가 '보낼 안내' 에 있어서 채용 계획 · 직원 수 · 주주총회 · 재무제표 읽기까지 뼈대로 딸려 와 60KB 넘게 늘었다(2027-01).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const STARTS = ['main.tsx', 'app/SupabaseApp.tsx', 'components/layout/AppShell.tsx']
/** 뼈대에 있으면 안 되는 것 — 가벼운 몫은 옆에 떼어 둔 파일로 */
const HEAVY = {
  'services/outbound.ts': "저장 꼴 · 낱말은 services/noticeShape",
  'services/finYears.ts': '재무제표 읽기',
  'services/docFacts.ts': '서류 읽기',
  'services/clientInsights.ts': '맞춤 추천 판정',
  'services/command/router.ts': '말 읽기',
  'services/command/runner.ts': '말로 시킨 일 실행',
  'services/hirePlan.ts': '채용 계획',
  'services/bizKind.ts': '업종 읽기',
  'certification/rules/officialRules.ts': '기업인증 기준표',
  'tools/policyFunding/diagnosis.ts': '정책자금 진단',
}

function resolve(from, spec) {
  if (!spec.startsWith('.')) return null
  const base = path.resolve(path.dirname(from), spec)
  for (const ext of ['', '.ts', '.tsx', '.js', '.mjs', '/index.ts', '/index.tsx']) {
    const f = base + ext
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return f
  }
  return null
}

/** 값으로 들여오는 파일만 */
function importsOf(file) {
  const text = fs.readFileSync(file, 'utf8')
  const out = []
  for (const m of text.matchAll(/(?:^|\n)\s*(?:import|export)\s+(type\s+)?((?:[^'";]*?)from\s+)?['"]([^'"]+)['"]/g)) {
    if (m[1]) continue
    const head = m[2] ?? ''
    const names = /^\s*\{([^}]*)\}\s*from/.exec(head)
    if (names && names[1].split(',').map((x) => x.trim()).filter(Boolean).every((x) => x.startsWith('type '))) continue
    const to = resolve(file, m[3])
    if (to) out.push(to)
  }
  return out
}

let bad = 0
for (const start of STARTS) {
  const first = path.join(ROOT, start)
  if (!fs.existsSync(first)) {
    console.log(`FAIL 시작 파일이 없어요 — ${start}`)
    bad += 1
    continue
  }
  const from = new Map([[first, null]])
  const queue = [first]
  while (queue.length) {
    const f = queue.shift()
    if (!/\.(tsx?|m?js)$/.test(f)) continue
    for (const to of importsOf(f)) if (!from.has(to)) (from.set(to, f), queue.push(to))
  }
  for (const [rel, why] of Object.entries(HEAVY)) {
    const hit = path.join(ROOT, rel)
    if (!fs.existsSync(hit)) {
      console.log(`FAIL 목록의 파일이 없어요 — ${rel}`)
      bad += 1
      continue
    }
    if (!from.has(hit)) continue
    const chain = []
    for (let x = hit; x; x = from.get(x)) chain.push(path.relative(ROOT, x))
    console.log(`FAIL ${start} 이 ${rel}(${why})를 끌어와요\n  ${chain.reverse().join('\n  → ')}`)
    bad += 1
  }
  console.log(`${start} — 들여오는 파일 ${from.size}개`)
}
console.log(bad ? `앱 뼈대 무게: ${bad}곳 고쳐야 해요` : '앱 뼈대 무게: 무거운 파일 0')
process.exit(bad ? 1 : 0)
