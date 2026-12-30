/**
 * D-1058 고객 후기 — 일을 마친 고객에게 부탁하고, 받은 말을 허락한 만큼만 다음 고객에게 보인다.
 *
 * 처음 만난 대표님이 가장 궁금해하는 것은 '맡겨 본 분은 어땠나' 인데, 예전에는 고객이 카톡으로 보내 준 고마운 말이 대화방에 묻혔다.
 * 어디까지 써도 되는지 여쭈었는지도 기억에만 있어, 쓰고 싶어도 못 쓰거나 이름을 그대로 쓰기 쉬웠다.
 *
 *  - 부탁하는 때는 소개 부탁과 같다(referral referMoment) — 부탁은 한 번에 하나라 둘 중 하나를 보내면 석 달은 조용하다.
 *  - 글은 받은 그대로 두고, 밖에 쓰는 말은 그 안의 문장을 고르기만 한다(고쳐 쓰거나 지어내지 않는다).
 *  - 써도 되는지 여쭙기 전(use 'no')인 후기는 어디에도 내밀지 않는다. 이름을 가리는 후기는 고객 이름 · 회사 이름을 바꿔 쓰고,
 *    회사 이름까지 허락한 후기도 사람 이름 · 번호는 넣지 않는다.
 *  - 금액이 든 문장은 꺼 둔 채 — 다음 고객에게 결과를 약속하는 말로 읽힐 수 있다.
 * 순수 함수 — 저장은 부르는 쪽(editClient) · AI 0 · 외부 발송 0.
 */
import type { ClientOpsRecord, ClientReview, ReviewUse } from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { scrubSecrets } from './clientBulkSecrets'
import { customerWho } from './customerWho'
import { buildNameIndex, findClientNames, hitKey, industryOf, maskClientNames, regionOf, type NameIndex, type NameSource } from './marketing/clientCase'
import type { OutboundNotice } from './outbound'
import { recentGood, type ReferMoment } from './referral'
import { publicName } from './sayName'
import { REVIEW_TEXT_MAX, REVIEWS_MAX } from './reviewShape'

/** 제안서 한 장에 넣는 후기 수 */
export const VOICES_MAX = 2

const DAY = /^\d{4}-\d{2}-\d{2}/

/* ------------------------------------------------------------------ */
/* 부탁                                                                 */
/* ------------------------------------------------------------------ */

/** 후기를 부탁하는 글 — 물어볼 것 셋 + 써도 되는지. 대가 · 할인은 말하지 않는다 */
export function reviewAskText(record: ClientOpsRecord, sender: string, moment: ReferMoment | null): string {
  const me = sender.trim()
  return [
    `안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`,
    publicName(moment?.work) ? `${publicName(moment?.work)} 일을 믿고 맡겨 주셔서 감사합니다.` : '늘 믿고 맡겨 주셔서 감사합니다.',
    '함께해 보신 느낌을 짧게 남겨 주시면 큰 힘이 됩니다. 떠오르는 것 하나만 적어 주셔도 됩니다.',
    '',
    '1. 맡기시기 전에 가장 고민이셨던 점',
    '2. 진행하면서 좋았던 점, 아쉬웠던 점',
    '3. 비슷한 고민을 하는 대표님께 해 주고 싶은 말씀',
    '',
    '보내 주신 말씀을 제 소개 글이나 제안서에 써도 될지도 알려 주세요. 회사 이름은 가리고 쓸 수 있습니다.',
    '바쁘시면 편하게 넘기셔도 괜찮습니다. 감사합니다.',
  ].join('\n')
}

export const reviewKey = (today: string): string => `review:${today}`

/** [보냈어요] — 보낼 안내와 같은 저장(notices · 활동 기록 · 되돌리기) */
export function reviewNotice(record: ClientOpsRecord, today: string, text: string): OutboundNotice {
  const id = reviewKey(today)
  return {
    key: `${record.id}|${id}`,
    kind: 'review',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: '후기 부탁',
    text,
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id },
    rank: 7,
  }
}

/** 말로 '후기 부탁했어' — 창에서 보낸 것과 같은 기록 */
export const reviewAskedNotice = (record: ClientOpsRecord, today: string, sender: string): OutboundNotice => reviewNotice(record, today, reviewAskText(record, sender, recentGood(record, today)))

/** 마지막으로 후기를 부탁한 날 — 그 뒤 받은 후기가 있으면 '' */
export function reviewAsked(record: Pick<ClientOpsRecord, 'notices' | 'reviews'>): string {
  const day = Object.entries(record.notices ?? {})
    .filter(([k]) => k.startsWith('review:'))
    .map(([, v]) => v.slice(0, 10))
    .sort()
    .at(-1)
  return day && !(record.reviews ?? []).some((r) => r.at >= day) ? day : ''
}

/* ------------------------------------------------------------------ */
/* 받은 후기                                                             */
/* ------------------------------------------------------------------ */

export const REVIEW_USES: readonly { key: ReviewUse; label: string; short: string }[] = [
  { key: 'hidden', label: '이름은 가리고 써도 된대요', short: '이름 가리고 씀' },
  { key: 'name', label: '회사 이름까지 써도 된대요', short: '회사 이름까지 씀' },
  { key: 'no', label: '아직 안 여쭤봤어요', short: '아직 안 씀' },
]
export const pickWord = (use: ReviewUse): string => REVIEW_USES.find((u) => u.key === use)?.short ?? ''

/** 받은 글 → 문장(부탁 글의 번호 '1.' 은 뺀다) */
export function sentencesOf(text: string): string[] {
  return String(text ?? '')
    .split(/\n+/)
    .map((l) => l.replace(/^\s*(?:\d{1,2}\s*[.)]|[-•·*])\s*/, '').trim())
    .filter(Boolean)
    .flatMap((l) => l.split(/(?<=[.!?~…])\s+/))
    .map((s) => s.trim())
    .filter(Boolean)
}

const MONEY = /\d[\d,.]*\s*(?:억|천\s*만|백\s*만|만|천)?\s*원|\d[\d,.]*\s*(?:억|천\s*만|백\s*만)|\d[\d.]*\s*(?:%|퍼센트|프로)|(?:몇|[일이삼사오육칠팔구십백천수]+)\s*(?:억|천\s*만|백\s*만)\s*원?/
export const hasMoney = (s: string): boolean => MONEY.test(s)

/** 처음 켜 둘 문장 — 금액이 든 문장은 꺼 둔다 */
export const firstOff = (text: string): number[] => sentencesOf(text).flatMap((s, i) => (hasMoney(s) ? [i] : []))

/** 저장하기 전 — 주민등록번호 · 비밀번호는 지우고 길이를 맞춘다 */
export const cleanReview = (raw: string): string => scrubSecrets(raw.replace(/\r\n?/g, '\n')).replace(/\n{3,}/g, '\n\n').trim().slice(0, REVIEW_TEXT_MAX).trim()

export interface ReviewInput {
  text: string
  use: ReviewUse
  off?: readonly number[]
  hide?: readonly ('region' | 'industry')[]
  work?: string
}

/** 후기 적기 · 고치기 — id 가 있던 것이면 그 줄만 바꾼다(받은 날은 그대로) */
export function withReview(record: ClientOpsRecord, id: string, input: ReviewInput, today: string, at?: string): ClientOpsRecord {
  const text = cleanReview(input.text)
  if (!text) return record
  const list = record.reviews ?? []
  const was = list.find((r) => r.id === id)
  const count = sentencesOf(text).length
  const off = [...new Set(input.off ?? [])].filter((i) => i >= 0 && i < count).sort((a, b) => a - b)
  const next: ClientReview = {
    id,
    at: was?.at || today,
    text,
    use: input.use,
    ...(off.length ? { off } : {}),
    ...(input.hide?.length ? { hide: [...input.hide] } : {}),
    ...(input.work?.trim() ? { work: input.work.trim().slice(0, 60) } : {}),
  }
  if (was && JSON.stringify(was) === JSON.stringify(next)) return record
  const reviews = was ? list.map((r) => (r.id === id ? next : r)) : [next, ...list].slice(0, REVIEWS_MAX)
  return withActivity({ ...record, reviews }, 'profile', was ? `고객 후기 고침 — ${pickWord(input.use)}` : `고객 후기 받음 — ${pickWord(input.use)}`, null, at)
}

export function withoutReview(record: ClientOpsRecord, id: string, at?: string): ClientOpsRecord {
  if (!record.reviews?.some((r) => r.id === id)) return record
  return withActivity({ ...record, reviews: record.reviews.filter((r) => r.id !== id) }, 'profile', '고객 후기 지움', null, at)
}

/* ------------------------------------------------------------------ */
/* 밖에 쓰는 말                                                          */
/* ------------------------------------------------------------------ */

type VoiceSource = NameSource & Pick<ClientOpsRecord, 'businessAddress' | 'contactTitle' | 'activity' | 'nextAction'>

/** 말한 분 — 사람 이름은 쓰지 않는다('경기 제조업 회사 대표님' · '한솔테크(주) 대표님') */
export function voiceWho(record: VoiceSource, review: Pick<ClientReview, 'use' | 'hide'>): string {
  const role = /대표님$/.test(customerWho(record)) ? '대표님' : '담당자님'
  if (review.use === 'name') return `${record.companyName.trim()} ${role}`
  const part = [review.hide?.includes('region') ? '' : regionOf(record.businessAddress), review.hide?.includes('industry') ? '' : industryOf(record)].filter(Boolean).join(' ')
  return part ? `${part} 회사 ${role}` : `함께한 회사 ${role}`
}

/** 고른 문장만 이어 — 이름을 가리고(회사 이름을 허락했으면 그 이름만 그대로) 번호는 지운다. 여쭙기 전이면 '' */
export function voiceText(record: VoiceSource, review: ClientReview, index: NameIndex = buildNameIndex([record])): string {
  if (review.use === 'no') return ''
  const said = sentencesOf(review.text)
    .filter((_, i) => !review.off?.includes(i))
    .join(' ')
  const keep = review.use === 'name' ? new Set(findClientNames(said, index).filter((h) => h.kind === 'company' && h.clientId === record.id).map(hitKey)) : undefined
  // 우리 고객이 아닌 번호도 밖에 나가는 말에는 넣지 않는다
  // 본인 회사 이름은 본인이 하는 말로('한 제조업 회사 직원들도' 가 아니라 '저희 회사 직원들도')
  const own: NameIndex = { matchers: index.matchers.map((m) => (m.clientId === record.id && m.kind === 'company' ? { ...m, alias: '저희 회사' } : m)) }
  return maskClientNames(said, own, { skip: keep })
    .replace(/(?<!\d)0\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/** 제안서 · 글에 넣을 수 있는 후기 하나 */
export interface Voice {
  /** '업체 id/후기 id' */
  key: string
  text: string
  who: string
  work: string
  /** 이 화면에만 보이는 업체 이름 */
  company: string
  at: string
}

export const voiceKey = (clientId: string, reviewId: string): string => `${clientId}/${reviewId}`

const squash = (v: string) => v.replace(/[\s·/,()]+/g, '')

/**
 * 지금 써도 되는 후기 — 허락한 것만 · 이 고객 자신의 후기는 빼고(그분께 그분 말을 보이지 않는다) · 보관한 업체 빼고.
 * 같은 일을 맡았던 분의 후기가 앞, 그다음 최근 것.
 */
export function voicesOf(records: readonly ClientOpsRecord[], o: { except?: string; works?: readonly string[] } = {}): Voice[] {
  const having = records.filter((r) => !r.archivedAt && r.id !== o.except && r.reviews?.some((v) => v.use !== 'no'))
  if (!having.length) return []
  const index = buildNameIndex(records)
  const want = (o.works ?? []).map(squash).filter(Boolean)
  const fits = (work: string) => (work && want.some((w) => w.includes(squash(work)) || squash(work).includes(w)) ? 0 : 1)
  return having
    .flatMap((r) =>
      (r.reviews ?? []).map((v) => ({ key: voiceKey(r.id, v.id), text: voiceText(r, v, index), who: voiceWho(r, v), work: v.work ?? '', company: r.companyName || '이름 없는 업체', at: v.at })),
    )
    .filter((v) => v.text !== '')
    .sort((a, b) => fits(a.work) - fits(b.work) || b.at.localeCompare(a.at))
}

/** 고른 것만 지금 기록으로 다시 — 그 사이 허락을 거두었거나 지운 후기는 빠진다 */
export function pickVoices(records: readonly ClientOpsRecord[], keys: readonly string[] | undefined, except?: string): Voice[] {
  if (!keys?.length) return []
  const all = new Map(voicesOf(records, { except }).map((v) => [v.key, v]))
  return keys.flatMap((k) => all.get(k) ?? []).slice(0, VOICES_MAX)
}

/** 복사할 한 덩어리 */
export const voiceLine = (v: Pick<Voice, 'text' | 'who'>): string => `"${v.text}"\n- ${v.who}`

/** 글 쓰기 사실 목록에 붙이는 말 — 글은 늘 이름을 가린 채 */
export function caseVoice(record: ClientOpsRecord): string {
  const v = (record.reviews ?? []).find((r) => r.use !== 'no' && voiceText(record, { ...r, use: 'hidden' }) !== '')
  return v ? voiceText(record, { ...v, use: 'hidden' }) : ''
}

export const reviewDay = (at: string): string => (DAY.test(at) ? `${Number(at.slice(5, 7))}/${Number(at.slice(8, 10))}` : '')
