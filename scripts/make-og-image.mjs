/**
 * D-595 링크 미리보기 그림 만들기 — 주소를 카카오톡 · 문자로 보냈을 때 카드에 뜨는 그림(1200×630).
 *
 *   node scripts/make-og-image.mjs
 *
 * 만드는 것: public/og-image.png. 제품 이름 · 한 줄 소개를 바꾸면 아래 글을 고치고 다시 돌린다
 * (브라우저로 그려 PNG 로 저장 — 다른 도구 필요 없음).
 * D-693 글꼴은 OS 와 같은 노토 산스 — 앱이 쓰는 꾸러미(@fontsource-variable/noto-sans-kr)에서 이 그림에 나온 글자의 조각만 담아 그린다.
 */
import { chromium } from 'playwright'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const W = 1200
const H = 630
const OUT = 'public/og-image.png'
const NAME = 'MIRAE AI LAB OS'
const HEAD = ['컨설턴트의 하루를', '한 화면에서']
const SUB = '고객 · 서류 · 일정 · 마케팅을 한곳에서 챙기는 업무 프로그램'

/** 노토 산스(가변) 가운데 이 그림의 글자가 든 조각만 data: 로 */
const NOTO = 'node_modules/@fontsource-variable/noto-sans-kr'
const used = [...new Set([...(HEAD.join('') + SUB + NAME)].map((c) => c.codePointAt(0)))]
const covers = (range) =>
  range.split(',').some((part) => {
    const [a, b] = part.trim().replace(/^U\+/i, '').split('-')
    const lo = parseInt(a, 16)
    const hi = b ? parseInt(b, 16) : lo
    return used.some((cp) => cp >= lo && cp <= hi)
  })
const fonts = existsSync(join(NOTO, 'index.css'))
  ? readFileSync(join(NOTO, 'index.css'), 'utf8')
      .split('@font-face')
      .slice(1)
      .map((block) => '@font-face' + block.slice(0, block.indexOf('}') + 1))
      .filter((face) => covers(/unicode-range:\s*([^;]+);/.exec(face)?.[1] ?? ''))
      .map((face) => face.replace(/url\(\.\/files\/([^)]+)\)/, (_, f) => `url(data:font/woff2;base64,${readFileSync(join(NOTO, 'files', f)).toString('base64')})`))
      .join('\n')
  : ''
const logo = `data:image/png;base64,${readFileSync('public/brand/mirae-ai-lab-logo-light.png').toString('base64')}`

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
${fonts}
*{box-sizing:border-box;margin:0;padding:0}
body{width:${W}px;height:${H}px;overflow:hidden;background:#0b1326;color:#fff;font-family:'Noto Sans KR Variable','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif}
.wrap{position:absolute;inset:0;padding:72px 96px;display:flex;flex-direction:column;justify-content:space-between}
.logo{height:84px;width:auto;align-self:flex-start;margin-left:-10px}
h1{font-size:84px;line-height:1.16;font-weight:800;letter-spacing:-0.02em}
p{margin-top:26px;font-size:32px;line-height:1.4;font-weight:500;color:#c3cbdb;letter-spacing:-0.01em}
.foot{display:flex;align-items:center;gap:18px;font-size:26px;font-weight:600;letter-spacing:0.14em;color:#8fa0bd}
.dot{width:12px;height:12px;border-radius:999px;background:#22c6e8}
</style></head><body><div class="wrap">
<img class="logo" src="${logo}" alt="">
<div><h1>${HEAD.join('<br>')}</h1><p>${SUB}</p></div>
<div class="foot"><span class="dot"></span><span>${NAME}</span></div>
</div></body></html>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
await page.setContent(html, { waitUntil: 'load' })
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: OUT, clip: { x: 0, y: 0, width: W, height: H }, type: 'png' })
await browser.close()
console.log('만듦', OUT, `${W}x${H}`, fonts ? '(노토 산스)' : '(기계 글꼴 — npm install 뒤에 다시)')
