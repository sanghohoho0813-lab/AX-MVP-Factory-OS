/**
 * D-252 대표님 답장 한 번에 넣기 — 대표: "기업인증도 하나하나 타자로 입력하는 건 절대 없어야 돼".
 *
 * [대표에게 질문 보내기] 로 보낸 카톡에 대표님이 답하면, 그 답장을 통째로 붙여 넣는다 → 질문마다 나눠 담는다.
 *   ① 번호로 — "1. 네 / 2) 2명 / ③ 있음 / 3번 …" (보내는 문구에 번호를 붙여 두었다)
 *   ② 순서로 — 번호가 없어도 답 줄 수가 질문 수와 같으면 차례대로(이때는 '순서로 나눔' 이라 표시 · 저장 전에 눈으로 확인)
 *   ③ 둘 다 안 되면 비워 두고 알린다 — 대표 화면에서는 [AI로 나눠 보기](cert.reply)가 남는다.
 * 지어내지 않는다: 답장에 없는 질문은 비워 둔다. 인사 · 카톡 머리(이름 · 시각)는 걷어 낸다.
 */

export interface ReplyAsk {
  /** 저장 이름표(notes 키) */
  key: string
  /** 보낸 질문 */
  text: string
}

export type ReplyHow = 'number' | 'order' | 'ai'

export interface ReplyPick {
  key: string
  question: string
  answer: string
  how: ReplyHow
}

/** 카톡 내보내기 · 붙여넣기 머리: "[김대표] [오후 3:12] …" · "2026. 10. 21. 오후 3:12, 김대표 : …" · "김대표 : …" */
const KAKAO_HEAD = [
  /^\s*\[[^\]]{1,20}\]\s*\[(?:오전|오후)\s*\d{1,2}:\d{2}\]\s*/,
  /^\s*\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?\s*(?:(?:오전|오후)\s*)?\d{1,2}:\d{2},?\s*[^:：]{1,20}\s*[:：]\s*/,
  /^\s*(?:오전|오후)\s*\d{1,2}:\d{2}\s*/,
]
/** 답이 아닌 줄 — 인사 · 맺음 · 날짜 줄 */
const NOISE = /^(?:-+\s*\d{4}년.*-+|안녕하세요[.!~, ]*(?:.{0,20}(?:입니다|이에요|예요|대표))?[.!~ ]*|네[,.!~ ]*대표님[.!~ ]*|감사합니다[.!~ ]*|고맙습니다[.!~ ]*|수고하세요[.!~ ]*|확인했습니다[.!~ ]*|답변\s*드립니다[.!~ :]*|아래와\s*같습니다[.!~ :]*)$/

const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'
/** 줄 앞 번호: "1." "1)" "1번" "Q1:" "□ 1." "(1)" "①" — "1.5억" · "10:30" 같은 숫자는 번호로 보지 않는다 */
const NUM_HEAD = /^\s*(?:[□■☐▶▷·\-*]\s*)?(?:Q\s*)?(?:\(\s*)?(\d{1,2})\s*(?:\)|\.(?!\d)|,(?=\s)|번\.?|:(?!\d)|：|\]|\s-)\s*/i
/** "6. 30까지 · 3. 2.(화) · 6. 30 시험" — 번호가 아니라 날짜 */
const DATE_HEAD = /^\s*(?:[1-9]|1[0-2])\.\s*(?:[1-9]|[12]\d|3[01])(?:\s*(?:\.|까지|부터|~|\()|\s+(?!명|개|건|년|억|만|천|원|%|곳|살|세|월|일|시간|번|회|대|호|평|톤|퍼센트|정도|이상|이하|쯤))/

function cleanLine(raw: string): string {
  // 전각 숫자 · 네모 숫자(1️⃣)도 번호다
  let s = raw.replace(/\u00a0/g, ' ').replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10)).replace(/([0-9])\ufe0f?\u20e3/g, '$1. ')
  for (const re of KAKAO_HEAD) s = s.replace(re, '')
  return s.trim()
}

/** 답 앞에 질문을 그대로 옮겨 적은 경우("연구전담인력은 몇 명? → 2명") 질문 부분을 걷어 낸다 */
function dropEcho(answer: string, question: string): string {
  const a = answer.trim()
  const q = question.replace(/\s+/g, ' ').trim()
  for (const cut of [q, q.replace(/[?？.]$/, '')]) {
    if (cut.length >= 6 && a.startsWith(cut)) return a.slice(cut.length).replace(/^\s*(?:[?？]\s*)?(?:→|->|=>|:|：|-|—)?\s*/, '').trim()
  }
  return a.replace(/^(?:→|->|=>|:|：|—)\s*/, '').trim()
}

type Mark = 'circ' | 'paren' | 'dot'
/** '3. 6. 30까지 시제품' — 다음 차례 번호 뒤에 날짜가 온 것(숫자 세 토막) */
const numberThenDate = (line: string, n: number): boolean => new RegExp(`^\\s*${n}\\.\\s*(?:[1-9]|1[0-2])\\.\\s*(?:[1-9]|[12]\\d|3[01])(?!\\d)`).test(line)

/** next = 이 차례에 올 번호(알 때만) — 날짜처럼 보여도 그 번호면 번호로 */
function numberOf(line: string, next = 0): { n: number; rest: string; mark: Mark; raw: string } | null {
  const c = CIRCLED.indexOf(line.trim().charAt(0))
  if (c >= 0) return { n: c + 1, rest: line.trim().slice(1).replace(/^[\s.)]*/, ''), mark: 'circ', raw: line.trim() }
  if (DATE_HEAD.test(line) && !(next && numberThenDate(line, next))) return null
  const m = NUM_HEAD.exec(line)
  if (!m) return null
  return { n: Number(m[1]), rest: line.slice(m[0].length), mark: /\)/.test(m[0]) ? 'paren' : 'dot', raw: line.trim() }
}

/** "1. 불량 때문에 2. 손으로 검사 3. 시제품" — 한 줄에 이어 쓴 번호를 줄로(다음 번호가 차례대로 올 때만) */
function unroll(line: string): string[] {
  const out: string[] = []
  let rest = line
  let want = 0
  for (let h = numberOf(rest); h && h.mark !== 'circ'; h = numberOf(rest, want)) {
    want = h.n + 1
    const next = new RegExp(`\\s(${h.n + 1}${h.mark === 'paren' ? '\\)' : '\\.'}\\s)`).exec(h.rest)
    if (!next || next.index === 0 || (DATE_HEAD.test(h.rest.slice(next.index + 1)) && !numberThenDate(h.rest.slice(next.index + 1), h.n + 1))) break
    const at = rest.length - h.rest.length + next.index
    out.push(rest.slice(0, at).trim())
    rest = rest.slice(at + 1)
  }
  return [...out, rest]
}

/**
 * 답장 → 질문마다. 같은 번호가 두 번이면 이어 붙인다. 번호 줄 뒤에 번호 없는 줄은 앞 번호의 답으로 잇는다.
 * 답 안의 작은 목록("4. 계획 / 1) 시제품 / 2) 시험")은 그 답에 잇는다 — 다른 질문의 칸으로 보내지 않는다.
 * leftover = 어느 질문에도 들어가지 않은 줄(번호 앞 인사 등은 버린다). unsure = 번호가 답의 목록인지 질문의 번호인지 헷갈림 · 번호 없이 차례로 나눔 → 칸마다 봐야 한다.
 */
export function splitReply(reply: string, asks: readonly ReplyAsk[]): { picks: ReplyPick[]; how: ReplyHow | null; leftover: string; unsure: boolean } {
  const lines = (reply ?? '').split(/\r?\n/).map(cleanLine).flatMap(unroll).filter((l) => l && !NOISE.test(l))
  if (!lines.length || !asks.length) return { picks: [], how: null, leftover: '', unsure: false }

  // ① 번호
  const byNum = new Map<number, string[]>()
  const loose: string[] = []
  let due = 1
  const heads = lines.map((l) => {
    const h = numberOf(l, due)
    if (h?.mark === 'dot') due = h.n + 1
    return h
  })
  let cur: number | null = null
  let main: Mark | null = null
  /** 답 안의 목록을 읽는 중 — 그 꼴과 다음에 올 번호 */
  let sub: { mark: Mark; next: number } | null = null
  let unsure = false
  lines.forEach((l, i) => {
    const h = heads[i]
    if (h && cur != null) {
      const into: string[] = byNum.get(cur) ?? []
      const follow = heads.slice(i + 1).find((x) => x)
      const starts = h.n === 1 && cur >= 1 && (h.mark !== main || (cur > 1 && follow?.n === 2 && follow.mark === h.mark))
      if (starts || (sub && sub.mark === h.mark && sub.next === h.n)) {
        // 질문의 번호와 같은 꼴의 목록은 헷갈린다 — 한 답에 모아 두고 봐 달라고 한다
        if (h.mark === main) unsure = true
        sub = { mark: h.mark, next: h.n + 1 }
        byNum.set(cur, [...into, h.raw])
        return
      }
    }
    if (h && h.n >= 1 && h.n <= asks.length) {
      sub = null
      main ??= h.mark
      cur = h.n
      const prev = byNum.get(cur) ?? []
      byNum.set(cur, h.rest ? [...prev, h.rest] : prev)
    } else if (cur != null) {
      // '6. 30까지' — 날짜로 읽었지만 마침 다음 번호이고 그 번호가 뒤에도 없으면 헷갈린다
      const m = /^\s*(\d{1,2})\.\s*\d/.exec(l)
      if (m && Number(m[1]) === cur + 1 && cur + 1 <= asks.length && !heads.slice(i + 1).some((x) => x?.n === (cur ?? 0) + 1)) unsure = true
      byNum.set(cur, [...(byNum.get(cur) ?? []), l])
    } else loose.push(l)
  })
  if (byNum.size > 0) {
    const picks: ReplyPick[] = []
    for (const [n, parts] of [...byNum.entries()].sort((a, b) => a[0] - b[0])) {
      const ask = asks[n - 1]
      const answer = dropEcho(parts.join(' ').replace(/\s+/g, ' '), ask.text)
      if (answer) picks.push({ key: ask.key, question: ask.text, answer, how: 'number' })
    }
    return { picks, how: 'number', leftover: loose.join('\n'), unsure }
  }

  // ② 순서 — 답 줄 수 = 질문 수일 때만(하나라도 다르면 어긋날 수 있어 나누지 않는다)
  if (lines.length === asks.length) {
    const picks = asks.map((a, i) => ({ key: a.key, question: a.text, answer: dropEcho(lines[i], a.text), how: 'order' as const })).filter((p) => p.answer)
    return { picks, how: 'order', leftover: '', unsure: true }
  }
  return { picks: [], how: null, leftover: lines.join('\n'), unsure: false }
}

/** AI 답(cert.reply) → 질문마다. title 또는 ref = q번호, body(없으면 detail) = 답. 없는 번호 · 빈 답은 버린다 */
export function replyPicksOfAi(items: readonly { title?: string; ref?: string; body?: string; detail?: string }[], asks: readonly ReplyAsk[]): ReplyPick[] {
  const out = new Map<string, ReplyPick>()
  for (const it of items ?? []) {
    const id = /^q(\d{1,2})$/i.exec(String(it.ref ?? '').trim()) ?? /^q(\d{1,2})$/i.exec(String(it.title ?? '').trim())
    if (!id) continue
    const ask = asks[Number(id[1]) - 1]
    const answer = String(it.body || it.detail || '').replace(/\s+/g, ' ').trim()
    if (!ask || !answer || /^(?:없음|답 없음|답변 없음|\(없음\)|-)$/.test(answer)) continue
    if (!out.has(ask.key)) out.set(ask.key, { key: ask.key, question: ask.text, answer, how: 'ai' })
  }
  return asks.map((a) => out.get(a.key)).filter((p): p is ReplyPick => !!p)
}
