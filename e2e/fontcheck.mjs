#!/usr/bin/env node
/**
 * D-693 OS 의 모든 글자가 정말 노토로 그려지는가 — 브라우저가 '실제로 그린 글꼴'을 글자 칸마다 잰다(CDP CSS.getPlatformFontsForNode).
 *
 * 대표: "OS 에 있는 모든 글자를 말하는 거야" — 글꼴 이름 줄(CSS)이 아니라 화면에 그려진 글꼴 기준.
 * 메뉴 화면 41곳 × PC 1280 · 휴대폰 390. 노토 가족(Noto Sans KR · Mono · Symbols 2 · Math · 그림 글자 Noto Color Emoji) 밖의 글꼴로 그린 글자 칸이 0 이어야 한다.
 * 노토 조각을 받기 전(swap)의 순간은 재지 않는다 — 화면마다 document.fonts.ready 뒤에 잰다.
 *
 * D-694 같은 길에서 대표 그림 아이콘을 담은 칸에 바탕 · 테두리 · 고리가 없는지도 본다(휴대폰은 [더보기] 판까지).
 *
 *   node e2e/fontcheck.mjs <baseUrl> [--json]
 */
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const JSON_OUT = process.argv.includes('--json')
const PATHS = [
  '/', '/ops/decide', '/assistant', '/ops/clients', '/ops/clients/cli_hansol', '/ops/clients/cli_hansol?tab=smart', '/ops/clients/cli_hansol?tab=docs',
  '/ops/clients/cli_hansol?tab=work', '/ops/clients/cli_hansol?tab=fees', '/ops/inbox', '/ops/calendar', '/ops/agents', '/money', '/settings',
  '/sales/board', '/sales/first-meeting', '/kpi', '/grants', '/guide', '/ai', '/why', '/upcoming', '/patent-venture',
  '/marketing', '/marketing/basics', '/marketing/shorts', '/marketing/threads', '/marketing/youtube?view=top', '/marketing?view=plan',
  '/modules/growth', '/modules/tax-finance', '/tools', '/tools/policy-funding', '/tools/employment', '/tools/labcare', '/tools/cert-os',
  '/tools/tax', '/tools/startup-tax', '/tools/cretop', '/tools/content', '/tools/homepage', '/sales/meeting',
]
const OK = /^Noto (Sans KR|Sans Mono|Sans Symbols 2|Sans Math|Color Emoji)/

let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) {
    pass++
    if (!JSON_OUT) console.log('PASS ', n)
  } else {
    fail++
    console.log('FAIL ', n, d === undefined ? '' : JSON.stringify(d).slice(0, 400))
  }
}

const browser = await chromium.launch()
const report = []
for (const [tag, viewport] of [
  ['PC', { width: 1280, height: 860 }],
  ['휴대폰', { width: 390, height: 844 }],
]) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...(tag === '휴대폰' ? { isMobile: true, hasTouch: true } : {}) })
  const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  let nodes = 0
  let iconTiles = 0
  const iconTileWhere = []
  const others = new Map()
  for (const path of PATHS) {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(1400)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(150)
    // 글자가 든 칸(보이는 것만)에 표시를 달고 CDP 로 하나씩 묻는다
    const count = await page.evaluate(() => {
      let i = 0
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      const seen = new Set()
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement
        if (!el || seen.has(el) || !n.textContent || !n.textContent.trim()) continue
        const r = el.getBoundingClientRect()
        const st = getComputedStyle(el)
        if (r.width === 0 || r.height === 0 || st.visibility === 'hidden' || st.display === 'none') continue
        seen.add(el)
        el.setAttribute('data-fontcheck', String(i++))
      }
      return i
    })
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 })
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-fontcheck]' })
    for (const nodeId of nodeIds) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId }).catch(() => ({ fonts: [] }))
      nodes++
      for (const f of fonts) {
        if (OK.test(f.familyName)) continue
        const { attributes } = await cdp.send('DOM.getAttributes', { nodeId })
        const at = attributes[attributes.indexOf('data-fontcheck') + 1]
        const text = await page.evaluate((k) => (document.querySelector(`[data-fontcheck="${k}"]`)?.textContent ?? '').trim().slice(0, 40), at)
        const key = f.familyName
        if (!others.has(key)) others.set(key, [])
        others.get(key).push({ path, text, glyphs: f.glyphCount })
      }
    }
    await page.evaluate(() => document.querySelectorAll('[data-fontcheck]').forEach((e) => e.removeAttribute('data-fontcheck')))
    // D-694 대표 그림 아이콘을 담은 칸에는 바탕 · 테두리 · 고리가 없다(휴대폰은 첫 화면에서 [더보기] 판도 연다)
    if (tag === '휴대폰' && path === '/') {
      const more = page.getByTestId('mobile-more')
      if (await more.count()) {
        await more.click()
        await page.waitForTimeout(400)
      }
    }
    const tiles = await page.evaluate(() =>
      [...document.querySelectorAll('[data-icon-art]')]
        .map((icon) => icon.parentElement)
        .filter((el) => el && el.tagName === 'SPAN')
        .filter((el) => {
          const st = getComputedStyle(el)
          const clear = (c) => c === 'transparent' || /rgba?\(.*,\s*0\)$/.test(c) || c === 'rgba(0, 0, 0, 0)'
          return !clear(st.backgroundColor) || st.backgroundImage !== 'none' || st.boxShadow !== 'none'
        })
        .map((el) => el.firstElementChild?.getAttribute('data-icon-slot') ?? '?'),
    )
    iconTiles += tiles.length
    if (tiles.length) iconTileWhere.push(`${path}: ${tiles.slice(0, 3).join(' · ')}`)
    if (tag === '휴대폰' && path === '/') await page.keyboard.press('Escape')
    void count
  }
  const list = [...others].map(([font, where]) => ({ font, count: where.length, where: where.slice(0, 5) }))
  report.push({ tag, screens: PATHS.length, textNodes: nodes, others: list })
  check(`${tag}: 화면 ${PATHS.length}곳 · 글자 칸 ${nodes}개 — 노토 밖 글꼴로 그린 칸 0`, list.length === 0, list)
  check(`${tag}: D-694 대표 그림 아이콘 칸 바탕 · 테두리 · 고리 0(왼쪽 메뉴 · 제목 · 모듈 카드 · 아래 메뉴${tag === '휴대폰' ? ' · 더보기 판' : ''})`, iconTiles === 0, iconTileWhere.slice(0, 5))
  await ctx.close()
}
await browser.close()
if (JSON_OUT) console.log(JSON.stringify(report, null, 1))
console.log(`\nfontcheck: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
