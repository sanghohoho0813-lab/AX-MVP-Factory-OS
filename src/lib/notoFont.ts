/**
 * D-693 글꼴은 노토 산스 하나 — 화면 CSS(--font-sans · --font-mono)가 닿지 않는 곳에서 쓰는 글꼴 이름 · 선언을 한 곳에.
 *
 * 대표: "OS에 있는 모든 글자를 말하는 거야" — 화면 안뿐 아니라 새 창으로 여는 문서(정산서 · 현황 보고 · 도면 인쇄),
 * 그림으로 내보내는 슬라이드(SVG → PNG), 글자에 글꼴을 직접 적는 옛 도구까지 노토로.
 *
 *  - NOTO_SANS / NOTO_MONO: 글꼴 이름 줄 — 앱이 내려 준 노토(가변) → 기기에 깔린 노토 → 기기 기본 한글 글꼴.
 *  - notoFontFaceCss(): 새 창(같은 출처 about:blank)에 넣을 @font-face 선언 — 이 화면이 이미 가진 선언을 주소만 절대 주소로 바꿔 옮긴다.
 *  - embedNotoFor(text): 그림(SVG → PNG)에 넣을 @font-face — 그림 안은 바깥 파일을 못 읽어서, 그 글자가 든 조각만 data: 로 담는다.
 */

export const NOTO_SANS = "'Noto Sans KR Variable', 'Noto Sans Symbols 2', 'Noto Sans Math', 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"
export const NOTO_MONO = "'Noto Sans Mono Variable', 'Noto Sans KR Variable', 'Noto Sans Symbols 2', 'Noto Sans Math', 'Noto Sans Mono', 'Noto Sans KR', monospace"

const FAMILIES = /^Noto Sans (KR Variable|Mono Variable|Symbols 2|Math)$/

interface FaceRule {
  css: string
  family: string
  ranges: [number, number][]
  url: string
}

function parseRanges(range: string): [number, number][] {
  if (!range) return [[0, 0x10ffff]]
  return range
    .split(',')
    .map((part) => part.trim().replace(/^U\+/i, ''))
    .filter(Boolean)
    .map((part): [number, number] => {
      if (part.includes('?')) return [parseInt(part.replace(/\?/g, '0'), 16), parseInt(part.replace(/\?/g, 'F'), 16)]
      const [a, b] = part.split('-')
      const lo = parseInt(a, 16)
      return [lo, b ? parseInt(b, 16) : lo]
    })
}

/** 이 화면이 가진 노토 @font-face 선언(주소는 절대 주소) */
function faceRules(): FaceRule[] {
  if (typeof document === 'undefined' || typeof CSSFontFaceRule === 'undefined' || !document.styleSheets) return []
  const out: FaceRule[] = []
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue // 다른 출처 스타일시트(읽을 수 없음)
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue
      const family = rule.style.getPropertyValue('font-family').replace(/["']/g, '').trim()
      if (!FAMILIES.test(family)) continue
      const src = rule.style.getPropertyValue('src')
      const m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(src)
      if (!m) continue
      const url = new URL(m[1], sheet.href ?? document.baseURI).href
      const css = rule.cssText.replace(/url\(\s*["']?[^"')]+["']?\s*\)/, `url("${url}")`)
      out.push({ css, family, ranges: parseRanges(rule.style.getPropertyValue('unicode-range')), url })
    }
  }
  return out
}

/** 새 창 문서의 <style> 맨 앞에 넣는다 — 같은 출처라 글꼴 파일을 그대로 받는다(받은 적 있으면 저장된 것) */
export function notoFontFaceCss(): string {
  return faceRules()
    .map((r) => r.css)
    .join('\n')
}

function covers(ranges: [number, number][], cp: number): boolean {
  return ranges.some(([lo, hi]) => cp >= lo && cp <= hi)
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/**
 * 그림(SVG → PNG)에 넣을 @font-face — text 에 나온 글자가 든 조각만 data: 로 담는다.
 * 못 받은 조각은 건너뛴다(그 글자는 기기 글꼴로 — 그림이 안 나오는 일은 없다).
 */
export async function embedNotoFor(text: string): Promise<string> {
  const cps = new Set<number>()
  for (const ch of text) cps.add(ch.codePointAt(0) as number)
  const need = faceRules().filter((r) => !r.family.startsWith('Noto Sans Mono') && [...cps].some((cp) => covers(r.ranges, cp)))
  const parts = await Promise.all(
    need.map(async (r) => {
      const data = await dataUrlOf(r.url)
      return data ? r.css.replace(/url\(\s*"[^"]+"\s*\)/, `url("${data}")`) : ''
    }),
  )
  return parts.filter(Boolean).join('\n')
}

/** 글꼴 조각 → data: 주소(한 번 만든 것은 다시 쓴다 — 글을 고칠 때마다 다시 받지 않게) */
const dataCache = new Map<string, Promise<string>>()
function dataUrlOf(url: string): Promise<string> {
  let hit = dataCache.get(url)
  if (!hit) {
    hit = fetch(url)
      .then(async (res) => (res.ok ? `data:font/woff2;base64,${toBase64(await res.arrayBuffer())}` : ''))
      .catch(() => '')
    hit.then((v) => {
      if (!v) dataCache.delete(url) // 못 받은 것은 다음에 다시
    })
    dataCache.set(url, hit)
  }
  return hit
}

/**
 * SVG 글(그림)에 노토를 담는다 — <img> · PNG 로 그릴 때 그림 안은 바깥 글꼴을 못 읽어서, 그림에 나온 글자의 조각을 그림 안에 넣는다.
 * 담지 못하면(받기 실패 · 시험 환경) 그대로 돌려준다 — 그림은 늘 나온다.
 */
export async function notoSvg(svg: string): Promise<string> {
  const text = svg.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ')
  const css = await embedNotoFor(text)
  if (!css) return svg
  const style = `<defs><style>${css}\ntext,tspan{font-family:${NOTO_SANS}}</style></defs>`
  return svg.replace(/<svg\b[^>]*>/, (open) => open + style)
}

/**
 * 새 창 · 내려받는 문서(HTML 글)에 노토를 입힌다 — 글꼴 선언 + 모든 글자 노토(문서 안 다른 글꼴 줄보다 먼저).
 * 같은 출처 새 창은 바로 노토 · 내려받은 파일은 인터넷이 되면 우리 주소에서 받고(글꼴 파일만 다른 출처 허용 — vercel.json),
 * 못 받으면 기기에 깔린 노토 → 기기 기본 한글 글꼴.
 */
export function notoHtml(html: string): string {
  const tag = `<style data-noto>${notoFontFaceCss()}\nhtml,body,body *{font-family:${NOTO_SANS} !important}</style>`
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${tag}</head>`)
  return tag + html
}
