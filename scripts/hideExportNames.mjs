// D-964 배포본에 남던 함수 이름을 짧은 이름으로 — 나중에 불러오는 조각(동적 import)은 내보내는 이름을 줄이지 못해
// 'briefInputOf · analyzeUploadedDocs · youthEnrollDeadlines' 같은 이름이 그대로 남았다(구조를 짐작하는 실마리).
// 빌드 끝(generateBundle)에서 모든 조각을 구문 나무로 읽어, 그 이름이 '조각 사이를 잇는 자리'에만 쓰일 때만 모든 조각에서 같은 짧은 이름으로 바꾼다.
//   잇는 자리 = export { x as 이름 } · import { 이름 as y } · 모듈.이름 · const { 이름: y } = await import(…)
//   그 밖의 자리(글자 · 객체 글자의 열쇠 · 클래스 · 지역 이름 · 줄임 꼴)에 한 번이라도 나오면 그 이름은 그대로 둔다(저장된 자료 · 서버 자료의 칸 이름과 겹칠 수 있다).
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseAst } from 'rolldown/parseAst'

// 브라우저 · 자바스크립트 내장 이름(trimLeft · status · json · scrollIntoView …) — 이런 이름은 아무 객체의 칸일 수 있어 바꾸지 않는다(독립 검토)
//   scripts/browserNames.json 은 크롬에서 window · 모든 생성자 · 그 원형의 칸 이름을 모은 것(4글자 이상)
let BUNDLER = ''
try {
  BUNDLER = JSON.parse(readFileSync(new URL('../node_modules/rolldown/package.json', import.meta.url), 'utf8')).version ?? ''
} catch {
  BUNDLER = ''
}
const BROWSER = new Set(JSON.parse(readFileSync(new URL('./browserNames.json', import.meta.url), 'utf8')))
for (const o of [Object, Array, String, Number, Boolean, Symbol, Promise, Map, Set, WeakMap, WeakSet, Date, RegExp, Error, Function, Math, JSON, Reflect, Intl, ArrayBuffer, Uint8Array, globalThis]) {
  for (let p = o; p; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) BROWSER.add(k)
  if (o.prototype) for (let p = o.prototype; p; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) BROWSER.add(k)
}

const NAME = /^[A-Za-z_$][\w$]*$/

function walk(node, visit, stack = []) {
  if (!node || typeof node.type !== 'string') return
  visit(node, stack)
  stack.push(node)
  for (const key of Object.keys(node)) {
    if (key === 'start' || key === 'end' || key === 'type') continue
    const v = node[key]
    if (Array.isArray(v)) {
      for (const x of v) if (x && typeof x.type === 'string') walk(x, visit, stack)
    } else if (v && typeof v.type === 'string') walk(v, visit, stack)
  }
  stack.pop()
}

/** 조각 사이를 잇는 자리인가 */
function linkSite(node, stack) {
  const parent = stack[stack.length - 1]
  const grand = stack[stack.length - 2]
  if (!parent) return false
  if (parent.type === 'ExportSpecifier') return parent.exported === node && parent.local !== node && parent.local?.name !== node.name
  if (parent.type === 'ImportSpecifier') return parent.imported === node && parent.local !== node && parent.local?.name !== node.name
  if (parent.type === 'MemberExpression') return parent.property === node && !parent.computed
  if (parent.type !== 'Property' || parent.key !== node || parent.computed || parent.shorthand) return false
  // const { 이름: y } = await import(…)
  if (grand?.type === 'ObjectPattern') return true
  if (grand?.type !== 'ObjectExpression') return false
  // 묶개가 만든 이름 판(모듈 네임스페이스) — __export(ns, { 이름: () => x, … }) · 모든 칸이 '() => 이름 하나'
  const getterOnly = grand.properties.every((p) => p.type === 'Property' && p.value?.type === 'ArrowFunctionExpression' && p.value.params.length === 0 && p.value.body?.type === 'Identifier')
  if (getterOnly && stack[stack.length - 3]?.type === 'CallExpression') return true
  // 묶개가 만든 나중 불러오기 꾸러미 — async () => { let { 이름: e } = await import(…); return { 이름: e } }
  const ret = stack[stack.length - 3]
  const fn = stack.slice(0, -3).reverse().find((x) => x.type === 'ArrowFunctionExpression' || x.type === 'FunctionExpression' || x.type === 'FunctionDeclaration')
  if (ret?.type === 'ReturnStatement' && fn?.body?.type === 'BlockStatement') {
    const first = fn.body.body[0]
    const init = first?.type === 'VariableDeclaration' ? first.declarations[0]?.init : null
    if (first?.declarations?.[0]?.id?.type === 'ObjectPattern' && init?.type === 'AwaitExpression' && init.argument?.type === 'ImportExpression') return true
  }
  return false
}

function aliasMaker(taken) {
  let i = 0
  return () => {
    for (;;) {
      const a = `$${(i++).toString(36)}`
      if (!taken.has(a)) return a
    }
  }
}

/** 바꾼 이름 수 · 그대로 둔 이름 수를 돌려준다(빌드 기록 · 시험용) */
export function hideNamesIn(files) {
  // ① 줄일 후보 — 조각이 내보내는 이름 가운데 길이 4 이상(줄인 이름 t · n … 은 이미 짧다)
  const cand = new Set()
  // 우리 코드만 든 조각이 내보내는 이름만(라이브러리 조각 — PDF · 그림 그리기 — 의 이름은 그 라이브러리 안에서 아무 객체의 칸으로도 쓰인다)
  const ours = (f) => !(f.moduleIds ?? []).some((id) => /node_modules/.test(id))
  for (const f of files) if (ours(f)) for (const e of f.exports ?? []) if (e !== 'default' && e.length >= 4 && NAME.test(e) && !BROWSER.has(e)) cand.add(e)
  if (!cand.size) return { renamed: 0, kept: [] }
  const words = new RegExp(`(?:^|[^\\w$])(${[...cand].sort((a, b) => b.length - a.length).map((n) => n.replace(/\$/g, '\\$')).join('|')})(?![\\w$])`, 'g')
  const bad = new Set()
  const why = new Map()
  const taken = new Set()
  const sites = new Map()
  for (const f of files) {
    const ast = parseAst(f.code)
    const list = []
    walk(ast, (node, stack) => {
      if (node.type === 'Identifier' || node.type === 'PrivateIdentifier') {
        taken.add(node.name)
        if (!cand.has(node.name)) return
        if (linkSite(node, stack)) list.push({ start: node.start, end: node.end, name: node.name })
        else {
          bad.add(node.name)
          if (!why.has(node.name)) why.set(node.name, `${stack[stack.length - 1]?.type}:${f.fileName ?? ''}:${f.code.slice(Math.max(0, node.start - 30), node.end + 20)}`)
        }
        return
      }
      // 글자 · 틀 글자 안에 나오면(저장 열쇠 · 칸 이름일 수 있다) 그대로 둔다
      const text = node.type === 'Literal' && typeof node.value === 'string' ? node.value : node.type === 'TemplateElement' ? node.value?.raw ?? '' : null
      if (text) for (const m of text.matchAll(words)) {
        bad.add(m[1])
        if (!why.has(m[1])) why.set(m[1], `글자:${text.slice(0, 60)}`)
      }
    })
    sites.set(f, list)
  }
  const next = aliasMaker(taken)
  const alias = new Map()
  for (const n of [...cand].sort()) if (!bad.has(n)) alias.set(n, next())
  if (!alias.size) return { renamed: 0, kept: [...bad].sort() }
  for (const f of files) {
    const list = sites.get(f).filter((s) => alias.has(s.name)).sort((a, b) => b.start - a.start)
    if (!list.length) continue
    let code = f.code
    for (const s of list) code = code.slice(0, s.start) + alias.get(s.name) + code.slice(s.end)
    f.code = code
  }
  if (process.env.HIDE_NAMES_WHY) for (const n of [...bad].sort()) console.log('[그대로]', n, why.get(n))
  return { renamed: alias.size, kept: [...bad].filter((n) => cand.has(n)).sort() }
}

/**
 * vite 플러그인 — 빌드 맨 끝(조각 글이 다 정해진 뒤)에.
 * 이름은 파일 이름(해시)이 정해진 뒤에 바뀐다 — 그래서 '같은 파일 이름 = 같은 내용' 이 깨지지 않게, 모든 모듈 글의 지문을
 * 모든 조각의 해시에 섞는다(augmentChunkHash). 글이 하나라도 바뀌면 모든 조각 이름이 바뀌어, 배포 전에 열어 둔 탭이
 * 새 조각을 옛 이름으로 받아 엉뚱한 함수를 부르는 일이 없다(옛 이름은 404 → 저절로 새로 고침 D-95 · 독립 검토 P0).
 * 대가: 배포마다 브라우저가 스크립트를 새로 받는다.
 */
export function hideExportNames() {
  const sources = new Map()
  let print = ''
  return {
    name: 'hide-export-names',
    apply: 'build',
    enforce: 'post',
    buildStart() {
      sources.clear()
      print = ''
    },
    transform(code, id) {
      // 스크립트 모듈만(그림 · ?url 같은 자산 모듈의 변환 글에는 빌드마다 바뀌는 자리표가 들어 있다 — 이름 바꾸기는 스크립트 글에만 달려 있다)
      if (/\.(?:[cm]?[jt]sx?|json)$/.test(id)) sources.set(id, createHash('sha256').update(code).digest('base64'))
      return null
    },
    augmentChunkHash() {
      if (!print) {
        // 이름 고르기에 쓰이는 것도 섞는다 — 브라우저 이름 목록 · 이 기계 Node · 묶개 판(이것만 바뀌어도 같은 파일 이름에 다른 내용이 나가지 않게 · 독립 검토 P2)
        const h = createHash('sha256').update('hide-export-names/v2').update([...BROWSER].sort().join(',')).update(process.version).update(BUNDLER)
        for (const id of [...sources.keys()].sort()) h.update(`${id}\0${sources.get(id)}\0`)
        print = h.digest('base64')
        if (process.env.HIDE_NAMES_DUMP) writeFileSync(process.env.HIDE_NAMES_DUMP, [...sources.keys()].sort().map((id) => `${sources.get(id)} ${id}`).join('\n'))
      }
      return print
    },
    generateBundle(_opts, bundle) {
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk')
      const r = hideNamesIn(chunks)
      this.info?.(`함수 이름 숨김: ${r.renamed}개 바꿈 · 그대로 ${r.kept.length}개`)
    },
  }
}
