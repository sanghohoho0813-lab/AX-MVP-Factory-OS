/**
 * D-1023 소개 — 만족한 고객이 다음 고객을 데려오는 길.
 *
 * 혼자 일하는 컨설턴트의 새 고객은 대부분 소개로 온다. 예전에는 '소개한 사람' 칸에 이름을 적는 것이 전부라,
 * 언제 부탁하면 좋은지 · 누가 누구를 소개했는지 · 고맙다는 인사를 했는지가 사람 기억에만 있었다.
 *
 *  - 부탁하기 좋은 때: 맡은 일을 끝내고 결과를 알린 뒤 · 지원금 · 자금이 들어온 지 14일 안(밀린 돈이 있거나 석 달 안에 부탁했으면 아니다)
 *  - 소개 주소: 상담 신청 주소 + ?by=<7자리>(lib/referTag) — 들어온 신청이 누구 소개인지 저절로 이어진다
 *  - 소개해 주신 분께: 보낼 안내에 고맙다는 인사 한 통 — 누가 신청했는지 · 계약했는지는 적지 않는다(신청한 분의 일이다)
 * 판정 · 예상 금액 · 보상(사례금) 이야기는 넣지 않는다. 순수 함수 — 외부 호출 0 · AI 0.
 */
import { contractStageOf, isGrantBookmark, type ClientOpsRecord } from '../types/clientOps'
import { serviceCallName } from '../content/clientOpsCatalog'
import { publicName, sayName } from './sayName'
import { localDateOf } from '../lib/appClock'
import { isReferCode, referCode, withBy } from '../lib/referTag'
import { MOVED_IN_TEXT } from './clientOpsActivity'
import { customerWho } from './customerWho'
import { feeStateOf, fundingFactsOf } from './feeStatus'
import { phoneDigits } from './clientTwin'
import type { OutboundNotice } from './outbound'
import { depositsOf } from './grants/deposits'

const DAY = /^\d{4}-\d{2}-\d{2}/
/** 끝낸 지 · 입금된 지 이만큼 안이 부탁하기 좋은 때 */
export const REFER_WINDOW_DAYS = 14
/** 한 번 부탁했거나 넘겼으면 이만큼은 다시 말하지 않는다 */
export const REFER_QUIET_DAYS = 90
/** 소개로 들어온 지 이만큼 안이면 고맙다는 인사 */
export const THANKS_DAYS = 14
export const REFER_SKIP = 'refer:skip'

const dayOf = (v: string | null | undefined): string => (v && DAY.test(v) ? (v.length > 10 ? localDateOf(v) : v) : '')
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const squash = (v: string) => v.replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|[\s·.,]/g, '').toLowerCase()
/** '정가람 대표님' → '정가람' */
const person = (v: string) => v.replace(/\s*(?:대표이사|대표자?|사장|이사장|원장|회장|소장)?\s*님?\s*$/, '').replace(/\s+/g, '').trim()
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/* ------------------------------------------------------------------ */
/* 누구 소개인가                                                        */
/* ------------------------------------------------------------------ */

export interface ReferredBy {
  /** 우리 고객이면 그 업체 — 모르면 null(이름만 적힌 분) */
  client: ClientOpsRecord | null
  /** 화면에 적을 글 — '정가람 대표님 (가람정밀)' · '김철수' */
  label: string
  /** 소개 주소 · 회사 이름으로 이은 것 — false 면 적힌 사람 이름만 같다(다른 분일 수 있다) */
  sure: boolean
}

/** 업체 여럿을 한 번에 볼 때 — 7자리 → 업체 · 이름 → 업체(같은 이름이 둘이면 짚지 않는다) */
export interface ReferIndex {
  byCode: ReadonlyMap<string, ClientOpsRecord>
  byName: ReadonlyMap<string, ClientOpsRecord | null>
  /** 전화 뒷자리까지 → 지금 쓰는 기록(보관한 기록 대신 · 둘이면 짚지 않는다) */
  byTel: ReadonlyMap<string, ClientOpsRecord | null>
}
export function referIndex(clients: readonly ClientOpsRecord[]): ReferIndex {
  const byCode = new Map<string, ClientOpsRecord>()
  const byName = new Map<string, ClientOpsRecord | null>()
  const byTel = new Map<string, ClientOpsRecord | null>()
  const put = (map: Map<string, ClientOpsRecord | null>, k: string, c: ClientOpsRecord, min: number) => {
    if (k.length < min) return
    const had = map.get(k)
    map.set(k, had === undefined || had?.id === c.id ? c : null)
  }
  for (const c of clients) {
    byCode.set(referCode(c.id), c)
    if (c.archivedAt) continue
    put(byName, squash(c.companyName ?? ''), c, 2)
    put(byName, person(c.representativeName ?? ''), c, 2)
    put(byTel, phoneDigits(c.contactPhone), c, 9)
  }
  return { byCode, byName, byTel }
}

const TITLE_LEFT = /^(?:대표이사|대표자?|사장|이사장|원장|회장|소장)?님?$/
/**
 * '가람정밀 정가람 대표님' 처럼 회사와 이름을 같이 적은 것 — 적힌 말이 그 업체의 회사 이름 · 대표 이름 · 직함으로 **다 설명될 때만**.
 * '삼성생명 김철수 지점장' · '노무사 김철수' 는 이름만 같은 다른 분일 수 있어 잇지 않는다.
 */
function byWords(typed: string, index: ReferIndex): ClientOpsRecord | null {
  const words = typed.split(/[\s·,/]+/).filter(Boolean)
  const hits = new Map<string, ClientOpsRecord>()
  words.forEach((w, i) => {
    for (const k of new Set([squash(w), person(w), squash(w + (words[i + 1] ?? ''))])) {
      const c = k.length >= 3 ? index.byName.get(k) : null
      if (c) hits.set(c.id, c)
    }
  })
  const all = [...hits.values()].filter((c) => {
    const company = squash(c.companyName ?? '')
    const left = squash(typed)
      .replace(company.length >= 2 ? company : '\0', '')
      .replace(person(c.representativeName ?? '').toLowerCase() || '\0', '')
    return company.length >= 2 && squash(typed).includes(company) && TITLE_LEFT.test(left)
  })
  return all.length === 1 ? all[0] : null
}

type Lead = Pick<ClientOpsRecord, 'id' | 'sales'> & Partial<Pick<ClientOpsRecord, 'contactPhone' | 'businessNumber' | 'contactEmail'>>
/** 같은 분의 두 기록인가 — 자기 소개 주소로 다시 신청한 고객을 '누구 소개' 라고 하지 않게 */
const samePerson = (a: Lead, b: ClientOpsRecord): boolean => {
  const same = (x: string | undefined, y: string | undefined, min: number) => {
    const [p, q] = [(x ?? '').replace(/\D/g, ''), (y ?? '').replace(/\D/g, '')]
    return p.length >= min && p === q
  }
  const mail = (a.contactEmail ?? '').trim().toLowerCase()
  return a.id === b.id || same(a.contactPhone, b.contactPhone, 9) || same(a.businessNumber, b.businessNumber, 10) || (!!mail && mail === (b.contactEmail ?? '').trim().toLowerCase())
}

/** 이 업체를 소개한 분 — 소개 주소(7자리)가 먼저, 없으면 '소개한 사람' 칸의 글이 우리 고객과 맞을 때만 잇는다 */
export function referredBy(record: Lead, index: ReferIndex): ReferredBy | null {
  const code = record.sales?.referCode ?? ''
  const typed = (record.sales?.referrer ?? '').trim()
  let hit = isReferCode(code) ? (index.byCode.get(code) ?? null) : null
  // 모으면서 보관한 기록이면 — 같은 전화의 지금 기록으로
  if (hit?.archivedAt) hit = index.byTel.get(phoneDigits(hit.contactPhone)) ?? hit
  let sure = !!hit
  if (!hit && typed) {
    hit = index.byName.get(squash(typed)) ?? null
    sure = !!hit && squash(hit.companyName ?? '') === squash(typed)
    if (!hit) hit = index.byName.get(person(typed)) ?? null
    if (!hit) {
      hit = byWords(typed, index)
      sure = !!hit
    }
  }
  if (hit && samePerson(record, hit)) {
    hit = null
    if (code && !typed) return null
  }
  if (hit) {
    const who = customerWho(hit, '')
    const name = hit.companyName || '이름 없는 업체'
    return { client: hit, label: who ? `${who} (${name})` : name, sure }
  }
  return typed ? { client: null, label: typed, sure: false } : null
}

/** 예전 목록을 한 번에 옮겨 온 업체 — 그 '소개한 사람' 은 지난 일이다 */
const movedIn = (c: Pick<ClientOpsRecord, 'activity'>): boolean => (c.activity ?? []).some((a) => a.text === MOVED_IN_TEXT)
/** 소개로 들어온 날 · 그 신청의 7자리(기록을 모았으면 들어온 신청의 것) */
const referDay = (c: ClientOpsRecord): string => dayOf(c.sales?.referIn?.at ?? c.createdAt)
const leadCode = (c: ClientOpsRecord): string => c.sales?.referIn?.lead ?? referCode(c.id)

/** 이 업체가 소개해 준 곳 — 최근 것부터 */
export function referredFrom(clientId: string, clients: readonly ClientOpsRecord[], index: ReferIndex = referIndex(clients)): ClientOpsRecord[] {
  return clients
    .filter((c) => !c.archivedAt && !!c.sales && (!!c.sales.referCode || !!c.sales.referrer) && referredBy(c, index)?.client?.id === clientId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/* ------------------------------------------------------------------ */
/* 부탁하기 좋은 때                                                     */
/* ------------------------------------------------------------------ */

export interface ReferMoment {
  /** '12/14 벤처인증 마무리' */
  why: string
  day: string
  /** 고객에게 보내는 글에 쓸 업무 이름 */
  work: string
}

/** 소개든 후기든 부탁은 한 번에 하나 — 후기를 부탁한 지 석 달 안이면 소개도 재촉하지 않는다(D-1058) */
const askedOn = (r: Pick<ClientOpsRecord, 'notices' | 'decided'>): string => {
  const days = Object.entries(r.notices ?? {}).filter(([k]) => /^(?:refer|review):/.test(k)).map(([, v]) => dayOf(v))
  return [...days, dayOf(r.decided?.[REFER_SKIP]?.at)].sort().at(-1) ?? ''
}

/** 끝낸 업무의 '완료 안내' 를 보냈나(outbound doneNotice 의 열쇠 — 'done:<날>@<업무+업무>' · 예전 'done:<날>') */
const toldDone = (r: Pick<ClientOpsRecord, 'notices'>, key: string, day: string): boolean =>
  Object.keys(r.notices ?? {}).some((k) => {
    if (!k.startsWith('done:')) return false
    const [on, list] = k.slice(5).split('@')
    return on >= day && (list === undefined || list.split('+').includes(key))
  })

/**
 * 최근 14일 안에 잘 끝난 일(맡은 업무 · 들어온 자금) 가운데 가장 가까운 것 — 부탁 글 첫 줄에 쓴다.
 * told — 먼저 챙겨 줄 때는 결과를 알린 뒤에만: 완료 안내를 보냈으면 다음 날부터, 안 보냈으면 사흘 뒤부터(말로 알렸을 수 있다)
 */
export function recentGood(record: ClientOpsRecord, today: string, told = false): ReferMoment | null {
  const inWindow = (d: string) => DAY.test(d) && d <= today && daysBetween(d, today) <= REFER_WINDOW_DAYS
  const found: ReferMoment[] = []
  const signed = dayOf(record.contract?.signedAt)
  for (const [key, st] of Object.entries(record.services ?? {})) {
    if (!st || st.status !== 'done') continue
    const day = dayOf(st.completedAt)
    // 끝낸 그날은 결과부터 말씀드리는 날이다 — 다음 날부터
    if (!inWindow(day) || day === today || (signed && day < signed)) continue
    if (told && daysBetween(day, today) < 3 && !toldDone(record, key, day)) continue
    const work = serviceCallName(key)
    found.push({ why: `${md(day)} ${work || '업무'} 마무리`, day, work })
  }
  for (const a of record.fundingApplications ?? []) {
    if (isGrantBookmark(a)) continue
    const day = depositsOf(a).at(-1)?.on ?? ''
    if (inWindow(day)) found.push({ why: `${md(day)} ${a.programName.trim() || '지원사업'} 입금`, day, work: sayName(a.programName) })
  }
  return found.sort((a, b) => a.day.localeCompare(b.day)).at(-1) ?? null
}

/** 고객 한 곳 — 지금이 소개를 부탁하기 좋은 때인가(아니면 null) */
export function referMoment(record: ClientOpsRecord, today: string): ReferMoment | null {
  if (record.archivedAt || contractStageOf(record.status) !== 'signed') return null
  const asked = askedOn(record)
  if (asked && daysBetween(asked, today) < REFER_QUIET_DAYS) return null
  // 밀린 돈을 받아야 하는 곳에 부탁을 먼저 하지 않는다
  const funding = fundingFactsOf(record.fundingApplications)
  if ((record.fees ?? []).some((f) => !f.receivedAt && feeStateOf(f, today, funding) === 'overdue')) return null
  return recentGood(record, today, true)
}

/** 오늘 부탁하기 좋은 고객 — 최근 일부터. 막 소개해 준 분께는 또 부탁하지 않는다(고맙다는 인사가 먼저) */
export function referDue(clients: readonly ClientOpsRecord[], today: string): { client: ClientOpsRecord; moment: ReferMoment }[] {
  const out: { client: ClientOpsRecord; moment: ReferMoment }[] = []
  for (const client of clients) {
    const moment = referMoment(client, today)
    if (moment) out.push({ client, moment })
  }
  if (!out.length) return out
  const index = referIndex(clients)
  return out
    .filter(({ client }) => !referredFrom(client.id, clients, index).some((c) => !movedIn(c) && daysBetween(referDay(c), today) < REFER_QUIET_DAYS))
    .sort((a, b) => b.moment.day.localeCompare(a.moment.day) || a.client.companyName.localeCompare(b.client.companyName, 'ko'))
}

/* ------------------------------------------------------------------ */
/* 글                                                                  */
/* ------------------------------------------------------------------ */

/** 대표님께 보내는 부탁 글 */
export function referAskText(record: ClientOpsRecord, sender: string, moment: ReferMoment | null, hasLink: boolean): string {
  const me = sender.trim()
  return [
    `안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`,
    publicName(moment?.work) ? `${publicName(moment?.work)} 일을 믿고 맡겨 주셔서 감사합니다.` : '늘 믿고 맡겨 주셔서 감사합니다.',
    '혹시 주변에 비슷한 고민을 하시는 대표님이 계시면 아래 글을 그대로 전해 주시겠어요?',
    hasLink ? '이름과 연락처만 남기시면 제가 직접 연락드리겠습니다.' : '연락 주시는 분께는 제가 정성껏 상담해 드리겠습니다.',
    '떠오르는 분이 안 계시면 편하게 넘기셔도 괜찮습니다. 감사합니다.',
  ].join('\n')
}

/** 고객이 아는 분께 그대로 전달할 글 — 소개하는 분의 이름 · 회사는 넣지 않는다(전달하는 분이 하는 말이다) */
export function referForwardText(o: { sender: string; specialties?: string; link?: string; phone?: string }): string {
  const what = (o.specialties ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  const phone = (o.phone ?? '').trim()
  return [
    '제가 회사 일로 도움받고 있는 컨설턴트 분이에요.',
    [o.sender.trim() || '담당 컨설턴트', what].filter(Boolean).join(' — '),
    o.link ? '궁금한 게 있으면 아래 주소에 이름과 연락처만 남겨 보세요. 직접 연락 주실 거예요.' : phone ? '궁금한 게 있으면 아래 번호로 편하게 연락해 보세요.' : '궁금한 게 있으면 제게 말씀해 주세요. 연결해 드릴게요.',
    ...(o.link ? [o.link] : phone ? [phone] : []),
  ].join('\n')
}

export const referLink = (intakeAddress: string, clientId: string): string => withBy(intakeAddress, clientId)

export const referKey = (today: string): string => `refer:${today}`

/** [보냈어요] — 보낼 안내와 같은 저장(notices · 활동 기록 · 되돌리기) */
export function referNotice(record: ClientOpsRecord, today: string, text: string): OutboundNotice {
  const id = referKey(today)
  return {
    key: `${record.id}|${id}`,
    kind: 'refer',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: '소개 부탁',
    text,
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id },
    rank: 7,
  }
}

/** 말로 '소개 부탁했어' — 창에서 보낸 것과 같은 기록(글은 그 창의 부탁 글) */
export const referAskedNotice = (record: ClientOpsRecord, today: string, sender: string): OutboundNotice => referNotice(record, today, referAskText(record, sender, recentGood(record, today), false))

export const withReferSkipped = (record: ClientOpsRecord, now: string): ClientOpsRecord => ({ ...record, decided: { ...(record.decided ?? {}), [REFER_SKIP]: { a: 'no', at: now } } })
export function withoutReferSkipped(record: ClientOpsRecord, before: { a: 'yes' | 'no'; at: string } | undefined): ClientOpsRecord {
  const decided = { ...(record.decided ?? {}) }
  if (before) decided[REFER_SKIP] = before
  else delete decided[REFER_SKIP]
  return { ...record, decided }
}

/* ------------------------------------------------------------------ */
/* 고맙다는 인사                                                        */
/* ------------------------------------------------------------------ */

/** 이미 고맙다고 한 신청들 — 열쇠 'thanks:<보낸 날>@<신청 7자리+…>' */
const thankedFor = (by: Pick<ClientOpsRecord, 'notices'>): Set<string> => new Set(Object.keys(by.notices ?? {}).filter((k) => k.startsWith('thanks:')).flatMap((k) => (k.split('@')[1] ?? '').split('+')))

/**
 * 소개해 주신 분께 — 소개로 들어온 지 14일 안이고 그 소개에 아직 인사를 안 했으면 한 통(여러 분을 소개했어도 한 통).
 * 고객 글에는 누가 신청했는지 · 무엇을 상담하는지 · 계약했는지를 적지 않는다.
 */
export function thanksNotices(clients: readonly ClientOpsRecord[], today: string, sender: string): OutboundNotice[] {
  const fresh = clients.filter((c) => {
    if (c.archivedAt || !c.sales || (!c.sales.referCode && !c.sales.referrer)) return false
    const ago = daysBetween(referDay(c), today)
    return ago >= 0 && ago <= THANKS_DAYS && !movedIn(c)
  })
  if (!fresh.length) return []
  const index = referIndex(clients)
  const groups = new Map<string, { by: ClientOpsRecord; leads: ClientOpsRecord[]; sure: boolean }>()
  for (const lead of fresh) {
    const from = referredBy(lead, index)
    const by = from?.client
    if (!by || by.archivedAt || thankedFor(by).has(leadCode(lead))) continue
    const g = groups.get(by.id) ?? { by, leads: [], sure: false }
    g.leads.push(lead)
    g.sure ||= from.sure
    groups.set(by.id, g)
  }
  const out: OutboundNotice[] = []
  for (const { by, leads, sure } of groups.values()) {
    leads.sort((a, b) => referDay(b).localeCompare(referDay(a)))
    // 어느 신청에 대한 인사인지까지 열쇠에 — 같은 날 나중에 온 소개도, 이미 인사한 소개도 헷갈리지 않게
    const id = `thanks:${today}@${leads.slice(0, 12).map(leadCode).join('+')}`
    const me = sender.trim()
    out.push({
      key: `${by.id}|${id}`,
      kind: 'thanks',
      clientId: by.id,
      companyName: by.companyName || '(이름 없음)',
      title: `소개해 주셔서 감사 · ${leads[0].companyName || '새 고객'}${leads.length > 1 ? ` 외 ${leads.length - 1}곳` : ''}`,
      ...(sure ? {} : { doubt: '적힌 이름만 같아요 — 이 분이 맞으면 보내세요' }),
      text: [`안녕하세요, ${customerWho(by)}.${me ? ` ${me}입니다.` : ''}`, '주변에 저를 소개해 주셔서 진심으로 감사합니다.', '소개해 주신 마음에 어긋나지 않게 정성껏 챙기겠습니다. 감사합니다.'].join('\n'),
      phone: by.contactPhone ?? '',
      mark: { type: 'notice', id },
      rank: 3,
    })
  }
  return out
}
