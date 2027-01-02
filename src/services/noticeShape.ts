/**
 * 보낸 안내의 저장 꼴 — 업체 기록을 읽을 때마다 쓰는 가벼운 것만.
 *
 * 업체 기록 창고(clientOpsService)는 로그인하면 어느 화면이든 꼭 받는다. 여기서 '보낼 안내' 전체(services/outbound)를 부르면 채용 계획 · 직원 수 ·
 * 주주총회 · 재무제표 읽기까지 모두 같이 받게 된다(2027-01 에 한 번 60KB 넘게 늘었다) — 이 파일은 아무것도 들여오지 않는다.
 */
import type { SentTrace } from '../types/clientOps'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** 약속 글이 대표님을 뵙는 일일 때만(내부 할 일 '서류 독촉 전화' · '견적서 쓰기' 는 안내하지 않는다) */
export const MEET_NOTICE_WORDS = /미팅|상담|방문|제안|만남|브리핑|설명회|회의|뵙|면담|실사/
/**
 * 만남 말이 있어도 컨설턴트가 혼자 할 일이면 안내하지 않는다(D-655 첫날 걷기에서 찾음) —
 * 상담 신청 링크로 들어온 잠재고객의 '상담 신청 — 연락드리기' 가 약속으로 잡혀 '… 연락드리기 일정 확인차 연락드립니다' 가 나왔다.
 * '제안서 보내기' · '미팅 준비' · '방문 일정 잡기' · '상담 신청(들어온 것)' 도 같은 까닭.
 */
export const MEET_NOTICE_SKIP = /연락\s*드리기|연락하기|전화\s*(?:드리기|하기)|회신|답장|보내기|보내\s*드리기|준비|작성|쓰기|정리|독촉|잡기|상담\s*신청|명함\s*인사/

const pairs = (v: unknown): [string, string][] =>
  Array.isArray(v) ? v.filter((x): x is [string, string] => Array.isArray(x) && typeof x[0] === 'string' && !!x[0] && typeof x[1] === 'string').map((x) => [x[0], x[1]]) : []

/** 저장된 값 다듬기 — 활동 기록 줄의 sent */
export function normalizeSentTrace(value: unknown): { sent?: SentTrace } {
  const v = (value && typeof value === 'object' ? value : null) as Record<string, unknown> | null
  if (!v || typeof v.on !== 'string' || !DAY.test(v.on)) return {}
  const ids = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string' && !!s) : [])
  const n = v.next as Record<string, unknown> | undefined
  return {
    sent: {
      on: v.on,
      ...(pairs(v.notices).length ? { notices: pairs(v.notices) } : {}),
      ...(pairs(v.resent).length ? { resent: pairs(v.resent) } : {}),
      ...(ids(v.closed).length ? { closed: ids(v.closed) } : {}),
      ...(n && typeof n.text === 'string' && typeof n.date === 'string' ? { next: { text: n.text, date: n.date } } : {}),
      ...(ids(v.todos).length ? { todos: ids(v.todos) } : {}),
    },
  }
}

/** 저장된 값 다듬기(clientOpsService.normalizeClientOps) — 'meet:' · 'fee:' · 'hello:' · 'got:' · 'done:' · 'reply:' · 'news:' · 'again:' · 'start:' · 'greet:' · 'apply:' · 'fin:' · 'renew:' · 'hire:' · 'staff:' · 'officer:' · 'keep:' · 'facts:' · 'late:' · 'met:' · 'slots:' 열쇠 · 날짜만 */
export function normalizeNotices(value: unknown): { notices?: Record<string, string> } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(-300)) {
    if (!/^(meet|fee|hello|got|done|reply|news|refer|thanks|again|start|greet|review|apply|fin|renew|hire|staff|officer|keep|facts|late|met|slots|paid):[^\s]{1,120}$/.test(k) || typeof v !== 'string' || !DAY.test(v)) continue
    out[k] = v
  }
  return Object.keys(out).length ? { notices: out } : {}
}

/**
 * 말한 종류의 안내인가('○○ 입금 확인 문자 줘 · 입금 안내 보냈어').
 * D-1139 '입금 확인' 은 따로 나오는 글일 때도 · 다른 입금 부탁이나 계약 첫 안내에 얹혀 나갈 때도 있다 — 받았다는 말이 없는 독촉 글을 내주지 않는다.
 */
export function noticeSays(n: { kind: string; mark: { type: string; id?: string; more?: unknown } }, kinds: readonly string[]): boolean {
  if (kinds.includes(n.kind)) return true
  if (!kinds.includes('paid') || n.mark.type !== 'notice') return false
  const more = (n.mark.more as { ids?: readonly string[] } | undefined)?.ids ?? []
  return [n.mark.id ?? '', ...more].some((id) => id.startsWith('paid:'))
}
