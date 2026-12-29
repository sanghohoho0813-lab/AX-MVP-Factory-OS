/**
 * D-1014 상담 신청에 남긴 말 → 첫 통화 · 첫 미팅.
 *
 * 예전에는 신청한 분이 적은 글('직원 3명 더 뽑으려는데 지원금 상담 받고 싶어요')이 업체 화면 › 더 보기 › 영업 › '대표 고민 한 줄' 입력칸에만 있었다.
 * 오늘 약속 · 첫 인사 · 결과 창 · 미팅 준비 어디에도 없어, 무엇을 물었는지 모른 채 전화하게 됐다.
 *  - 읽는 것은 있는 칸(sales.concern) 하나 — 새 칸 0 · 글을 고치거나 뜻을 덧붙이지 않는다(그대로 보여 준다)
 *  - 고객에게 보내는 글에는 넣지 않는다(화면에만)
 * 가벼운 파일 — 오늘 화면 · 안내 문구가 같이 쓴다.
 */
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'

/** 상담 신청 링크로 들어온 업체의 첫 할 일(서버 0027 이 적는 글 그대로) */
export const HELLO_NEXT_ACTION = '상담 신청 — 연락드리기'
/** 서버 0027 이 남기는 첫 활동 기록의 앞머리 */
const BY_LINK = '상담 신청 링크로 직접 신청'

type Who = Partial<Pick<ClientOpsRecord, 'activity' | 'nextAction'>>

/** 상담 신청 링크로 직접 신청한 분인가 */
export const cameByLink = (r: Who): boolean => (r.nextAction ?? '').trim() === HELLO_NEXT_ACTION || (r.activity ?? []).some((a) => a.text.startsWith(BY_LINK))

const AT_TIME = /\s*·\s*(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s*)?\d{1,2}\s*시(?:\s*(?:반|\d{1,2}\s*분))?\s*$/
/** 아직 첫 연락 전인가 — 그 할 일이 그대로 남아 있거나('상담 신청 — 연락드리기'), 날 · 시각을 옮겨 적은 것('첫 통화 · 오후 3시') · 업체 화면에서 고른 '첫 연락' */
export const isFirstCall = (text: string): boolean => [HELLO_NEXT_ACTION, '첫 통화', '첫 연락'].includes(text.replace(AT_TIME, '').trim())

export interface LeftWords {
  /** '남긴 말'(직접 적어 보낸 글) · '대표 고민'(내가 적은 글) */
  label: string
  text: string
}

/** 계약 전 업체의 남긴 말 · 대표 고민 — 없으면 null */
export function leftWords(record: Pick<ClientOpsRecord, 'status' | 'sales' | 'activity' | 'nextAction'>): LeftWords | null {
  if (contractStageOf(record.status) !== 'pre') return null
  const text = (record.sales?.concern ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return null
  // 그 뒤 내가 고쳐 적었으면 더는 '남긴 말' 이 아니다
  const mine = (record.activity ?? []).some((a) => a.kind === 'sales' && a.text.includes('대표 고민'))
  return { label: cameByLink(record) && !mine ? '남긴 말' : '대표 고민', text }
}

/** 같은 번호의 다른 업체 — 이미 있는 고객이 상담 신청 링크로 또 신청하면 새 업체가 하나 더 생긴다(서버는 언제나 새로 넣는다). 합치지 않고 알려만 준다 */
export function samePhoneClient(record: Pick<ClientOpsRecord, 'id' | 'contactPhone'>, all: readonly Pick<ClientOpsRecord, 'id' | 'companyName' | 'contactPhone' | 'archivedAt'>[]): { id: string; name: string } | null {
  const digits = (v: string | undefined) => (v ?? '').replace(/\D/g, '').replace(/^82/, '0')
  const mine = digits(record.contactPhone)
  if (mine.length < 9) return null
  const hit = all.find((c) => c.id !== record.id && !c.archivedAt && digits(c.contactPhone) === mine)
  return hit ? { id: hit.id, name: hit.companyName || '(이름 없음)' } : null
}

/** 한 줄에 보일 만큼 — 낱말 가운데서 끊지 않는다 */
export function shortWords(text: string, max = 60): { short: string; cut: boolean } {
  if (text.length <= max) return { short: text, cut: false }
  const head = text.slice(0, max)
  const at = head.lastIndexOf(' ')
  return { short: `${head.slice(0, at > max * 0.6 ? at : max).replace(/[\s,.·]+$/, '')}…`, cut: true }
}
