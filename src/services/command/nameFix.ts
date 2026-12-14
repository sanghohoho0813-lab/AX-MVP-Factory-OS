/**
 * D-916 받아 적기에서 업체 이름이 조금 틀렸을 때 — '다움에너지 잔금 받았어' 가 '다음 에너지 잔금 받았어' 로 · '한솔테크' 가 '한솔텍' 으로 들어오면
 * 길잡이가 업체를 못 찾아 아무것도 안 됐다(AI 로 넘어감).
 *
 * 틀린 이름을 말없이 바꿔 쓰면 엉뚱한 업체에 적힐 수 있다 — 그래서 고치지 않고 '혹시 ○○ 말씀이세요?' 한 장을 띄우고,
 * 한 번 누르면 고친 말을 같은 길잡이에 다시 넣는다(부르는 쪽이 한다). 고친 말이 길잡이에 읽힐 때만 띄운다.
 *  - 이름 3글자 넘게 · 글자 하나만 다름(빠짐 · 더함 · 바뀜) · 'ㅔ크/텍' 같은 흔한 받아 적기 꼴 · 띄어 쓴 이름('다음 에너지')도 붙여 본다
 *  - 맞는 업체가 딱 하나일 때만 · 말에 업체 이름이 이미 있으면(찾았으면) 하지 않는다
 * 규칙으로 읽는다 — AI 가 아니다.
 */
import { findClients, normName, type NamedClient } from '../homeAsk/homeAsk'

/** 낱말 끝 토씨(고친 뒤 그대로 붙인다) */
const TAIL = /(이랑|하고|한테|에게|에서|으로|께서|까지|부터|은|는|이|가|을|를|에|의|도|랑|와|과|로|께)$/

/** 글자 하나만 다른가(빠짐 · 더함 · 바뀜) */
function oneOff(a: string, b: string): boolean {
  if (a === b) return false
  if (Math.abs(a.length - b.length) > 1) return false
  if (a.length === b.length) {
    let diff = 0
    for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff += 1
    return diff === 1
  }
  const [s, l] = a.length < b.length ? [a, b] : [b, a]
  for (let i = 0; i < l.length; i += 1) if (l.slice(0, i) + l.slice(i + 1) === s) return true
  return false
}

/** 흔한 받아 적기 꼴을 이름 쪽으로('텍' → '테크') */
const sttForm = (t: string): string => t.replace(/텍$/, '테크').replace(/텍(?=[가-힣])/, '테크')

export interface NameFix {
  /** 고친 말 */
  fixed: string
  /** 업체 이름(화면에 보일 이름) */
  name: string
  clientId: string
  /** 들은 낱말 */
  heard: string
}

export function nearClientFix(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}): NameFix | null {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (raw.length < 4 || raw.length > 120 || findClients(raw, clients, aliases).length) return null
  const words = raw.split(' ')
  const names = clients.map((c) => ({ c, n: normName(c.companyName) })).filter((x) => x.n.length >= 3)
  const found: { fix: NameFix; start: number; span: number }[] = []
  for (let i = 0; i < words.length; i += 1) {
    for (let span = 1; span <= 2 && i + span <= words.length; span += 1) {
      const joined = words.slice(i, i + span).join('')
      const tail = TAIL.exec(joined)?.[0] ?? ''
      const core = normName(tail && joined.length - tail.length >= 3 ? joined.slice(0, -tail.length) : joined)
      if (core.length < 3) continue
      for (const { c, n } of names) {
        const hit = sttForm(core) === n || oneOff(core, n) || oneOff(sttForm(core), n)
        // 세 글자 이름은 첫 글자가 같을 때만(우연히 비슷한 낱말을 이름으로 읽지 않게)
        if (!hit || (n.length === 3 && core[0] !== n[0])) continue
        const shown = c.companyName.replace(/\(주\)|㈜|주식회사/g, '').trim()
        const keepTail = tail && joined.length - tail.length >= 3 ? tail : ''
        const fixedWords = [...words.slice(0, i), `${shown}${keepTail}`, ...words.slice(i + span)]
        found.push({ fix: { fixed: fixedWords.join(' '), name: shown, clientId: c.id, heard: words.slice(i, i + span).join(' ') }, start: i, span })
      }
    }
  }
  const ids = new Set(found.map((f) => f.fix.clientId))
  if (ids.size !== 1) return null
  // 같은 업체를 여러 자리에서 찾았으면 가장 긴 자리(띄어 쓴 이름을 붙인 것)
  found.sort((a, b) => b.span - a.span || a.start - b.start)
  return found[0].fix
}

/**
 * D-920 넣을 할 일 줄에서도 — '다음 에너지 미팅 내일 3시 넣어 줘' 가 업체 없이 '다음 에너지 미팅' 으로 들어가던 것.
 * 업체가 안 붙은 업무 줄에 등록 업체와 한 글자만 다른 이름이 있으면 그 줄을 고친 이름 · 그 업체로 바꾸고 `nameFix`(들은 낱말)를 단다.
 * 고친 줄이 있으면 부르는 쪽이 판에서 한 번 누르게 한다(말없이 넣지 않는다 — 판에 '다음 에너지 → 다움에너지' 가 보인다).
 */
export function fixTodoNames<T extends { content: string; clientId: string | null; kind: string; nameFix?: string }>(
  items: readonly T[],
  clients: readonly NamedClient[],
  aliases: Readonly<Record<string, string>> = {},
): { items: T[]; fixed: boolean } {
  let fixed = false
  const out = items.map((it) => {
    if (it.clientId || it.kind !== 'work') return it
    const f = nearClientFix(it.content, clients, aliases)
    if (!f) return it
    fixed = true
    return { ...it, content: f.fixed, clientId: f.clientId, nameFix: f.heard }
  })
  return { items: out, fixed }
}
