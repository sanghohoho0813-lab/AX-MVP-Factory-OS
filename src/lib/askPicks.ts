/**
 * D-1116 상담 신청 화면에서 눌러서 답한 것 — 무엇이 궁금한지 · 어떤 회사인지 · 언제 전화가 좋은지.
 *
 * 공개 신청 화면(/ask)이 받는 양을 늘리지 않게 규칙만 둔다(업체 자료 · 화면 0).
 *  - 서버가 받는 칸은 그대로다. 누른 답은 '하고 싶은 말' 맨 앞에 사람이 읽을 수 있는 한 줄로 실려 오고
 *    '(눌러 주신 답: 사업 자금 · 대출, 직원 채용 지원금 / 법인 / 직원 5~9명 / 전화는 오후) ', 업체 기록을 읽을 때 떼어 따로 둔다(salesPipeline.normalizeSales → sales.asked).
 *  - 아는 답으로만 된 줄만 읽는다 — 신청한 분이 괄호로 적은 글은 그대로 남긴 말이다.
 */
/** 무엇이 맞는지 모르는 분 — 다른 것과 같이 고르지 않는다 */
export const ASK_UNSURE = '잘 모르겠어요'
export const ASK_TOPICS = ['사업 자금 · 대출', '정부 지원사업', '직원 채용 지원금', '세금', '인증 · 특허', ASK_UNSURE] as const
export const ASK_BIZ = ['법인', '개인사업자', '창업 준비 중'] as const
export const ASK_STAFF = ['직원 없음', '직원 1~4명', '직원 5~9명', '직원 10~29명', '직원 30명 이상'] as const
const BY_TEXT = '문자 먼저'
export const ASK_CALL = ['오전', '점심때', '오후', '저녁', BY_TEXT] as const

export interface AskPicks {
  topics: string[]
  biz: string
  staff: string
  /** 언제 전화가 좋은지 — '문자 먼저' 도 여기에 */
  call: string
}
export const NO_PICKS: AskPicks = { topics: [], biz: '', staff: '', call: '' }

const has = (list: readonly string[], v: string): boolean => list.includes(v)
const oneOf = (list: readonly string[], v: unknown): string => (typeof v === 'string' && list.includes(v) ? v : '')
/** '전화는 오후' · '문자 먼저' */
export const callWord = (call: string): string => (call && call !== BY_TEXT ? `전화는 ${call}` : call)
export const byText = (call: string): boolean => call === BY_TEXT

/** 모양 다듬기 — 아는 답만 · 창업 준비 중이면 직원 수는 묻지 않은 것. 하나도 없으면 null */
export function cleanPicks(v: unknown): AskPicks | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const picked = Array.isArray(o.topics) ? ASK_TOPICS.filter((t) => (o.topics as unknown[]).includes(t)) : []
  const biz = oneOf(ASK_BIZ, o.biz)
  const out: AskPicks = {
    topics: picked.length > 1 ? picked.filter((t) => t !== ASK_UNSURE) : picked,
    biz,
    staff: biz === '법인' || biz === '개인사업자' ? oneOf(ASK_STAFF, o.staff) : '',
    call: oneOf(ASK_CALL, o.call),
  }
  return out.topics.length || out.biz || out.call ? out : null
}

/** 칩을 눌렀다 뗐다 — '잘 모르겠어요' 는 혼자 · 다른 것을 고르면 저절로 빠진다 */
export function toggleTopic(list: readonly string[], t: string): string[] {
  if (list.includes(t)) return list.filter((x) => x !== t)
  return t === ASK_UNSURE ? [t] : [...list.filter((x) => x !== ASK_UNSURE), t]
}

/** 다시 신청하며 또 누른 것 — 나중에 누른 칸이 먼저, 안 누른 칸은 앞서 누른 그대로(저녁만 다시 눌렀다고 무엇이 궁금한지가 사라지지 않게) */
export function joinPicks(before: AskPicks | null | undefined, after: AskPicks | null | undefined): AskPicks | null {
  if (!before || !after) return after ?? before ?? null
  const biz = after.biz || before.biz
  return cleanPicks({ topics: [...before.topics, ...after.topics], biz, staff: after.staff || (biz === before.biz ? before.staff : ''), call: after.call || before.call })
}

const HEAD = '(눌러 주신 답: '
/** 신청 글 맨 앞에 붙일 한 줄 — 누른 것이 없으면 '' */
export function pickTag(raw: AskPicks): string {
  const p = cleanPicks(raw)
  return p ? `${HEAD}${[p.topics.join(', '), p.biz, p.staff, callWord(p.call)].filter(Boolean).join(' / ')}) ` : ''
}

/** 표시 안의 답 — 아는 답이 아닌 것이 섞였으면 사람이 적은 글이다(null) */
function parsePicks(inner: string): AskPicks | null {
  const p: AskPicks = { ...NO_PICKS }
  for (const bit of inner.split(' / ')) {
    const call = bit.replace(/^전화는 /, '')
    if (has(ASK_BIZ, bit)) p.biz = bit
    else if (has(ASK_STAFF, bit)) p.staff = bit
    else if (has(ASK_CALL, call) && callWord(call) === bit) p.call = call
    else if (bit.split(', ').every((t) => has(ASK_TOPICS, t))) p.topics = bit.split(', ')
    else return null
  }
  return cleanPicks(p)
}

/** 실려 온 글 → 표시를 뗀 글 · 누른 답(다시 보낸 글에 또 실려 오면 칸마다 합친다 — 답만 다시 보낸 것은 글 자리가 비니 꼬리도 뗀다) */
export function readPickTag(text: string): { text: string; picks: AskPicks | null } {
  let picks: AskPicks | null = null
  const out = text.replace(/\(눌러 주신 답: ([^()]{1,160})\)\s*/g, (whole, inner: string) => {
    const got = parsePicks(inner)
    if (!got) return whole
    picks = joinPicks(picks, got)
    return ''
  })
  return { text: picks ? out.replace(/(?:^\s*(?:·\s*)?|\s+·\s+)\d{1,2}\/\d{1,2} 다시 보낸 글:\s*(?=\s·\s+\d{1,2}\/\d{1,2} 다시 보낸 글:|$)/g, '').replace(/^\s*·\s*(?=\d{1,2}\/\d{1,2} 다시 보낸 글:)/, '').trim() : text, picks }
}

/** 화면에 보일 한 줄 — '사업 자금 · 대출, 직원 채용 지원금 / 법인 · 직원 5~9명 / 전화는 오후' */
export const pickLine = (p: AskPicks): string => [p.topics.join(', '), [p.biz, p.staff].filter(Boolean).join(' · '), callWord(p.call)].filter(Boolean).join(' / ')
