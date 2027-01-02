/**
 * D-1123 빈 칸 한 통으로 여쭙기 — 회사 정보가 비어 있으면 추천 · 안내 · 일정이 거의 나오지 않는다.
 *
 *   ① 아직 모르는 것만 골라 번호를 붙여 한 통으로(사업자등록증 한 장이면 안 적어도 되는 것은 앞쪽에 모아 그렇다고 알린다)
 *   ② [보냈어요] — 무엇을 몇 번으로 여쭸는지가 열쇠(`facts:<보낸 날>@biz+start+…`)에 남는다. 답장의 번호는 보낸 그때의 번호다
 *   ③ 답장을 그대로 붙여 넣으면 번호마다 나눠 읽는다 — **또렷한 것만 켠 채**, 헷갈리는 것은 끈 채 까닭과 함께, 못 읽은 것은 비워 둔다
 *   ④ 사람이 본 뒤에 저장. 서류로 확인된 값은 대표님 말씀으로 바꾸지 않는다
 *
 * 지키는 것 — 보내지 않는다(복사 · 문자 열기까지) · 주민등록번호 · 비밀번호는 읽기 전에 지운다 · 답장을 AI 에 보내지 않는다 ·
 * 고객 글에 까닭(무엇을 판정하려고)을 쓰지 않는다 · 금액 · 가능성을 말하지 않는다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { contractStageOf } from '../types/clientOps'
import { splitReply } from '../certification/core/replySplit'
import { addDaysLocal } from './clientOpsNextAction'
import { bizNoChecksumOk } from './bizNoRead'
import { scrubSecrets } from './clientBulkSecrets'
import { tidyBizNo, tidyEmail } from './clientBulkPaste'
import { tableBirth, tableDate } from './clientBulkMore'
import { withCustomField } from './clientOpsService'
import { businessTypeOf } from './clientOrder'
import { customFactValue, formatWon, parseWonInput, readFact, usableFactValue, withFactValue } from './customerFacts'
import { customerWho } from './customerWho'
import { monthIn, settleMonthOf } from './fiscalMonth'
import { withHeardPlan } from './hirePlan'
import { talkAnswers, talkNumbers, type TalkAnswer } from './homeAsk/homeTalk'
import type { OutboundNotice } from './outbound'
import { noShares } from './yearDates'
import { isMetro, readArea } from './regions'
import { ARREARS_LABEL, LOAN_LABEL } from './saidArrears'
import { scenarioAnswer, withScenarioAnswer } from './scenarioAnswers'
import { josa } from '../lib/josa'

export type FactAskKey = 'biz' | 'start' | 'where' | 'what' | 'staff' | 'sales' | 'birth' | 'settle' | 'tax' | 'credit' | 'loan' | 'rights' | 'hire' | 'mail'

export interface FactAsk {
  key: FactAskKey
  /** 화면에 보이는 짧은 이름 */
  label: string
  /** 고객 글의 한 줄 */
  say: string
  /** 알면 무엇이 열리나(화면에만) */
  why: string
  /** 사업자등록증 한 장이면 안 적어도 되는 것 */
  card: boolean
  /** 처음에 켜 둘까 */
  on: boolean
}

const year = (today: string) => Number(today.slice(0, 4))
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const has = (r: ClientOpsRecord, key: string) => !!readFact(r, key)?.value?.trim()

/**
 * 아직 모르는 것 — 이미 적힌 것은 묻지 않는다. basic = 전문 모듈이 닫힌 계정(까닭에 모듈 · 판정 이야기를 쓰지 않는다 · 자금 이야기는 꺼 둔다).
 * topics = 상담 신청에서 궁금하다고 한 것('정책자금' 이면 밀린 세금 · 신용점수를 켠다)
 */
export function blankAsks(record: ClientOpsRecord, today: string, opts: { basic?: boolean; topics?: readonly string[] } = {}): FactAsk[] {
  const basic = !!opts.basic
  const kind = businessTypeOf(record)
  const fund = (opts.topics ?? []).some((t) => /자금|대출/.test(t))
  const hire = (opts.topics ?? []).some((t) => /고용|채용|직원/.test(t))
  const out: FactAsk[] = []
  const put = (on: boolean, key: FactAskKey, label: string, say: string, why: string, card = false) => out.push({ key, label, say, why, card, on })
  if (!record.businessNumber?.trim()) put(true, 'biz', '사업자등록번호', '사업자등록번호', '법인인지 개인인지 · 세금계산서', true)
  if (!has(record, 'establishedAt')) put(true, 'start', '개업일', '사업을 시작하신 날 (사업자등록증의 개업일)', basic ? '업력 · 1년 일정표' : '업력으로 갈리는 자금 · 감면 · 지원사업', true)
  if (!has(record, 'businessAddress')) put(true, 'where', '사업장 위치', '사업장이 있는 곳 (시 · 군 · 구까지)', basic ? '가는 김에 들를 곳 · 길찾기' : '지역으로 갈리는 지원사업 · 감면', true)
  if (!record.industry?.trim() && !record.businessItem?.trim() && !record.businessCategory?.trim()) put(true, 'what', '하는 일', '주로 하시는 일 (만드시는 것 · 파시는 것)', basic ? '업종에 맞는 이야기' : '업종으로 갈리는 자금 · 감면', true)
  if (!has(record, 'employeeCount')) put(true, 'staff', '직원 수', '4대보험에 가입된 직원 수 (대표님은 빼고)', basic ? '직원 수에 따라 챙길 것' : '고용지원금 · 기업 규모 · 직원 수에 따라 챙길 것')
  if (!has(record, 'revenue')) put(true, 'sales', '지난해 매출', `${year(today) - 1}년 매출 (대략이어도 괜찮습니다)`, basic ? '회사 규모에 맞는 이야기' : '정책자금 한도 · 기업 규모')
  // '없음' 이라고 하신 지 1년 안이면 다시 묻지 않는다
  if (!has(record, 'certifications') && !has(record, 'patents') && !((record.decided?.[NO_RIGHTS]?.at ?? '').slice(0, 10) > addDaysLocal(today, -365))) put(true, 'rights', '인증 · 특허', '갖고 계신 인증이나 특허 (벤처 · 이노비즈 · 여성기업 등 · 없으시면 없음)', basic ? '유효기간 챙기기' : '가점 · 감면 · 유효기간 챙기기')
  if (kind === 'corporation' && !noShares(record.companyName) && settleMonthOf(record) === null) put(false, 'settle', '결산월', '결산하시는 달 (보통 12월입니다)', '법인세 · 주주총회 날짜')
  // 창업한 지 5년 안이면 대표님 나이로 감면이 갈린다 — 그때만 켜 둔다(개업일을 모르면 꺼 둔다)
  const begun = usableFactValue(record, 'establishedAt')
  const young = !basic && !!begun && addDaysLocal(begun, 365 * 5) > today
  if (!has(record, 'representativeBirth')) put(young, 'birth', '대표님 생년월일', '대표님 생년월일 (연령에 따라 달라지는 제도가 있습니다)', basic ? '연령에 따라 달라지는 제도' : '청년 창업 · 감면')
  if (!customFactValue(record, ARREARS_LABEL)) put(fund, 'tax', '밀린 세금 · 보험료', '세금이나 4대보험료 가운데 밀린 것이 있으신지', '자금을 신청할 수 있는지')
  if (!customFactValue(record, LOAN_LABEL)) put(fund, 'loan', '쓰고 있는 대출', '지금 쓰고 계신 정책자금 · 보증서 대출 (기관과 대략 남은 금액)', basic ? '지금 쓰시는 자금' : '남은 한도')
  if (!customFactValue(record, '대표 신용점수')) put(false, 'credit', '대표 신용점수', '대표님 신용점수 (아시는 만큼만 · 나이스 또는 올크레딧)', '신청할 기관')
  if (!basic && !record.hirePlans?.length && scenarioAnswer(record, 'hireAny') === null && scenarioAnswer(record, 'hireYouth') === null)
    put(hire, 'hire', '채용 계획', '앞으로 반년 안에 직원을 뽑으실 계획', '뽑기 전에 먼저 신청할 것')
  if (!record.contactEmail?.trim()) put(false, 'mail', '이메일', '세금계산서를 받으실 이메일', '세금계산서')
  // 한 통에 일곱 가지까지만 켜 둔다 — 많으면 답이 오지 않는다
  let n = 0
  return out.map((a) => (a.on && (n += 1) > ASK_ON_MAX ? { ...a, on: false } : a))
}
export const ASK_ON_MAX = 7
/** 인증 · 특허가 없다고 하신 날(업체 기록 `decided`) */
const NO_RIGHTS = 'none:rights'
/** 한 통에 이보다 많이는 못 켠다 */
export const ASK_MAX = 9

const askOf = (key: FactAskKey, today: string): FactAsk | null => blankAsks({ companyName: '(주)빈칸', customFields: [], shareholderRegister: [] } as unknown as ClientOpsRecord, today).find((a) => a.key === key) ?? null
const KEYS: readonly FactAskKey[] = ['biz', 'start', 'where', 'what', 'staff', 'sales', 'rights', 'settle', 'birth', 'tax', 'loan', 'credit', 'hire', 'mail']

/** '1 ~ 3번' · '1 · 3번' */
function numbersText(ns: readonly number[]): string {
  if (ns.length > 2 && ns.every((n, i) => i === 0 || n === ns[i - 1] + 1)) return `${ns[0]} ~ ${ns[ns.length - 1]}번`
  return `${ns.join(' · ')}번`
}

/** 카톡 · 문자 글 — 번호는 켠 차례대로(다시 여쭐 때는 처음 보낸 번호 그대로) */
export function askFactsText(record: ClientOpsRecord, asks: readonly { key: FactAskKey; say: string; card: boolean; no?: number }[], opts: { sender?: string; today: string; again?: boolean }): string {
  const list = asks.map((a, i) => ({ ...a, no: a.no ?? i + 1 }))
  const meet = record.nextActionDueDate && record.nextActionDueDate > opts.today && /미팅|상담|방문|제안|뵙|면담|설명/.test(record.nextAction) ? record.nextActionDueDate : ''
  const day = meet ? `${Number(meet.slice(5, 7))}월 ${Number(meet.slice(8, 10))}일(${'일월화수목금토'[new Date(`${meet}T00:00:00`).getDay()]})` : ''
  const signed = contractStageOf(record.status) === 'signed'
  const why = opts.again
    ? `지난번에 여쭌 것 가운데 ${list.length === 1 ? '한 가지만' : `${list.length}가지만`} 더 여쭙니다. 번호 옆에 짧게 답해 주시면 됩니다.`
    : `${day ? `${day}에 뵙기 전에 미리 살펴보려고` : signed ? '챙겨 드릴 것을 빠뜨리지 않으려고' : '대표님 회사에 맞는 것을 미리 살펴보려고'} ${list.length === 1 ? '한 가지' : '몇 가지'} 여쭙니다. 번호 옆에 짧게 답해 주시면 됩니다.`
  const card = list.filter((a) => a.card).map((a) => a.no)
  return [
    `안녕하세요, ${customerWho(record)}.${opts.sender ? ` ${opts.sender}입니다.` : ''}`,
    why,
    '',
    ...list.map((a) => `${a.no}. ${a.say}`),
    '',
    '모르시는 것은 비워 두셔도 됩니다.',
    ...(card.length ? [`사업자등록증 사진을 보내 주시면 ${josa(numbersText(card), '은/는')} 안 적으셔도 됩니다.`] : []),
    ...(list.some((a) => a.key === 'birth') ? ['주민등록번호 뒷자리는 적지 말아 주세요.'] : []),
  ].join('\n')
}

/* ------------------------------------------------------------------ */
/* 보낸 것                                                               */
/* ------------------------------------------------------------------ */

export const factsNoticeKey = (on: string, keys: readonly FactAskKey[]): string => `facts:${on}@${keys.join('+')}`

export interface FactsAsked {
  id: string
  /** 처음 보낸 날 */
  on: string
  /** 마지막으로 보낸 날 */
  last: string
  keys: FactAskKey[]
  /** 답장을 넣었나 */
  got: boolean
}
const isAskKey = (k: string): k is FactAskKey => (KEYS as readonly string[]).includes(k)

/** 가장 최근에 여쭌 것 — 번호 차례 그대로 */
export function lastFactsAsked(record: Pick<ClientOpsRecord, 'notices' | 'decided'>): FactsAsked | null {
  let best: FactsAsked | null = null
  for (const [id, last] of Object.entries(record.notices ?? {})) {
    const m = /^facts:(\d{4}-\d{2}-\d{2})@(.+)$/.exec(id)
    if (!m) continue
    const keys = m[2].split('+').filter(isAskKey)
    if (!keys.length || (best && (best.on > m[1] || (best.on === m[1] && best.last >= last)))) continue
    best = { id, on: m[1], last, keys, got: !!record.decided?.[`got:${id}`] }
  }
  return best
}

/** 여쭌 것 가운데 아직 빈 칸 — 처음 보낸 번호 그대로 */
export function leftAsks(record: ClientOpsRecord, asked: FactsAsked, today: string): { key: FactAskKey; label: string; say: string; card: boolean; no: number }[] {
  const blank = new Set(blankAsks(record, today).map((a) => a.key))
  return asked.keys.flatMap((key, i) => {
    const a = blank.has(key) ? askOf(key, today) : null
    return a ? [{ key, label: a.label, say: a.say, card: a.card, no: i + 1 }] : []
  })
}

export function factsNotice(record: ClientOpsRecord, keys: readonly FactAskKey[], text: string, today: string, again: FactsAsked | null = null): OutboundNotice {
  const id = again ? again.id : factsNoticeKey(today, keys)
  return {
    key: `${record.id}|${id}`,
    kind: 'facts',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: again ? '회사 정보 다시 여쭙기' : `회사 정보 ${keys.length}가지 여쭙기`,
    text,
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id },
    rank: 90,
  }
}

/** 확인할 것 — 보낸 지 사흘이 지났는데 답장을 아직 안 넣었다(한 달까지 · 빈 칸이 남았을 때만) */
export const FACTS_WAIT = 3
export function factsWaiting(record: ClientOpsRecord, today: string): { asked: FactsAsked; left: ReturnType<typeof leftAsks> } | null {
  if (record.archivedAt || record.sales?.stage === 'lost') return null
  const asked = lastFactsAsked(record)
  if (!asked || asked.got || addDaysLocal(asked.last, FACTS_WAIT) > today || addDaysLocal(asked.on, 30) < today) return null
  const left = leftAsks(record, asked, today)
  return left.length ? { asked, left } : null
}

/* ------------------------------------------------------------------ */
/* 답장 읽기                                                             */
/* ------------------------------------------------------------------ */

export interface FactPick {
  key: FactAskKey
  /** 보낸 번호 */
  no: number
  label: string
  /** 대표님이 적은 말 */
  said: string
  /** 칸에 넣을 값 — 못 읽었으면 '' */
  value: string
  /** 화면 글 */
  show: string
  /** 켜 둔 채 내밀어도 되나 */
  sure: boolean
  /** 꺼 둔 · 못 읽은 까닭 */
  note: string
}
interface Read {
  value: string
  show?: string
  sure?: boolean
  note?: string
}

const DUNNO = /^(?:잘\s*)?(?:모르|몰라|모름)|(?:잘|정확히|아직)\s*(?:은|는)?\s*(?:모르|몰라)|확인\s*(?:해\s*봐야|해\s*보고|후에)|알아보고|나중에/
const NONE = /^(?:아직\s*|따로\s*|지금은\s*|현재\s*|전혀\s*|하나도\s*|딱히\s*|그런\s*(?:것|거)\s*)?(?:없|무$|0$|안\s*(?:갖|가지)|아니|아뇨|해당\s*(?:없|사항\s*없))/
const YES = /^(?:네|예|넵|응|있|맞)/
/** 말끝 · 군말 */
const trimSay = (t: string): string =>
  t
    .trim()
    .replace(/^(?:네|예|넵|음|아|저희는|저희|우리는|현재는?|지금은?)[,.\s]+/, '')
    .replace(/[\s.!~^ㅎㅋ]+$/, '')
    .replace(/\s*(?:입니다만|입니다|이에요|예요|이고요|이구요|이요|있습니다|있어요|에\s*있(?:습니다|어요)|요|임)$/, '')
    .trim()
const DATE_IN = /(?<!\d)(?:(?:19|20)\d{2}|\d{2})\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}(?!\d)\s*일?|(?<!\d)(?:19|20)\d{6}(?!\d)/g

const unread = (note: string): Read => ({ value: '', note })

const READ: Record<FactAskKey, (t: string, r: ClientOpsRecord, today: string) => Read> = {
  biz: (t) => {
    const hits = [...t.matchAll(/(?<!\d)\d{3}[-\s.]?\d{2}[-\s.]?\d{5}(?!\d)/g)].map((m) => tidyBizNo(m[0].replace(/[\s.-]/g, ''))).filter(Boolean)
    const one = [...new Set(hits)]
    if (one.length !== 1) return unread(one.length ? '번호가 둘이에요 — 어느 사업장인지 확인해 주세요' : '열 자리 번호를 찾지 못했어요')
    return bizNoChecksumOk(one[0]) ? { value: one[0] } : { value: one[0], sure: false, note: '사업자등록번호 꼴이 아니에요 — 잘못 적으셨을 수 있어요' }
  },
  start: (t, _r, today) => {
    const hits = t.match(DATE_IN) ?? []
    if (hits.length !== 1) return unread(hits.length ? '날짜가 둘이에요 — 개업일을 골라 적어 주세요' : '몇 년 몇 월 며칠인지까지 있어야 넣을 수 있어요')
    const day = tableDate(hits[0], 1950, year(today))
    if (!day || day > today) return unread('날짜를 읽지 못했어요')
    const rest = t.replace(hits[0], ' ').replace(/개업일?|설립일?|창업일?|사업\s*(?:을|자)?|시작(?:일)?|등록(?:일)?|했(?:습니다|어요)|입니다|이에요|예요|요|에|부터|은|는|[\s.,:()~]/g, '')
    return rest.length <= 2 ? { value: day } : { value: day, sure: false, note: '다른 이야기가 같이 적혀 있어요 — 개업일이 맞는지 봐 주세요' }
  },
  where: (t) => {
    const v = trimSay(t).slice(0, 120)
    const at = readArea(v.replace(/[,()]/g, ' ').split(/\s+/).filter(Boolean))
    if (!at) return unread('어느 시 · 군 · 구인지 읽지 못했어요')
    if (/공장|지점|본점|본사|창고|두\s*곳|이전|옮기|예정|그리고|\//.test(v)) return { value: v, sure: false, note: '사업장이 둘 이상이거나 옮기는 이야기 같아요' }
    // '서울' 만 적으셨다 — 구까지 알아야 쓸 데가 많다
    return v.length <= 3 && (!at.area.city || isMetro(at.area.city)) ? { value: v, sure: false, note: '어느 구인지까지 여쭤보면 더 좋아요' } : { value: v }
  },
  what: (t) => {
    const v = trimSay(t.replace(/[.!~\s]+$/, '')
      .replace(/(?:을|를)?\s*(?:만들(?:고\s*있)?(?:습니다|어요|고요?)?|만듭니다)$/, ' 제조')
      .replace(/(?:을|를)?\s*(?:팝니다|팔고\s*있?(?:습니다|어요)?|팔아요|판매\s*(?:합니다|해요|하고\s*있?(?:습니다|어요)?))$/, ' 판매')
      .replace(/(?:을|를)?\s*(?:운영\s*(?:합니다|해요|하고\s*있?(?:습니다|어요)?))$/, ' 운영')
      .replace(/(?:을|를)?\s*(?:합니다|해요|하고\s*있?(?:습니다|어요)?|하고요?)$/, ''))
      .replace(/\s+/g, ' ')
      .trim()
    if (v.length < 2) return unread('무슨 일인지 읽지 못했어요')
    return v.length <= 30 ? { value: v } : { value: v.slice(0, 60), sure: false, note: '글이 길어요 — 짧게 고쳐 넣어 주세요' }
  },
  staff: (t) => {
    if (NONE.test(t) || /^(?:저\s*|대표(?:님)?\s*)?(?:혼자|1인\s*(?:기업|사업자)|혼자\s*(?:합니다|해요))/.test(t)) return { value: '0명', show: '0명(대표님 혼자)' }
    const ns = [...t.replace(/(\d),(?=\d{3}(?!\d))/g, '$1').matchAll(/(?<![\d.])(\d{1,4})\s*(?:명|분|인)?(?!\s*(?:년|월|일|개월|살|세|%|[\d.]))/g)].map((m) => Number(m[1]))
    const words = ns.length ? null : talkNumbers(`직원 ${trimSay(t)}`, 2100).find((n) => n.key === 'employeeCount')
    if (words) ns.push(Number(/\d+/.exec(words.value)?.[0] ?? 0))
    if (!ns.length) return unread('몇 명인지 읽지 못했어요')
    if (ns.length > 1 || /[~∼]|\d\s*-\s*\d/.test(t)) return unread('숫자가 둘이에요 — 4대보험에 든 분만 몇 명인지 적어 주세요')
    const n = ns[0]
    if (/(?:대표|저|본인)(?:님)?\s*(?:까지\s*)?(?:포함|합쳐|까지)/.test(t)) return n > 0 ? { value: `${n - 1}명`, sure: false, note: `대표님까지 ${n}명이라고 하셔서 한 분을 뺐어요` } : unread('몇 명인지 읽지 못했어요')
    if (/알바|아르바이트|프리랜서|일용|외주|파견|계약직|가족/.test(t)) return { value: `${n}명`, sure: false, note: '4대보험에 든 분만 센 것인지 봐 주세요' }
    return { value: `${n}명` }
  },
  sales: (t, _r, today) => {
    if (NONE.test(t)) return unread('매출이 없다고 하셨어요 — 메모에 남겨요')
    const own = /(?:20)?\d{2}\s*년|작년|재작년|올해|지난\s*해/.test(t)
    // '3,200,000,000원 · 32억 5천만' — 숫자만 적은 답
    const plain = own || !/[억만천원]|\d{7}/.test(t.replace(/,/g, '')) ? null : parseWonInput(trimSay(t))
    if (plain && plain >= 1_000_000) return { value: `${plain}|${year(today) - 1}`, show: `${year(today) - 1}년 ${formatWon(plain)}` }
    const hits = talkNumbers(own ? `${/매출/.test(t) ? '' : '매출 '}${trimSay(t)}` : `${year(today) - 1}년 매출 ${trimSay(t)}`, year(today)).filter((n) => n.key === 'revenue')
    if (hits.length !== 1) return unread('얼마인지 읽지 못했어요 — 억 · 만 단위로 적어 주세요')
    const won = Number(hits[0].value)
    if (!(won >= 1_000_000)) return unread('금액이 너무 작아요 — 단위를 확인해 주세요')
    const y = hits[0].asOf || String(year(today) - 1)
    return { value: `${won}|${y}`, show: `${y}년 ${formatWon(won)}` }
  },
  birth: (t, _r, today) => {
    const hit = t.match(DATE_IN)?.[0] ?? /(?<!\d)\d{6}(?!\d)/.exec(t)?.[0] ?? ''
    const day = hit ? tableBirth(hit, today) : ''
    return day ? { value: day } : unread('몇 년 몇 월 며칠인지까지 있어야 넣을 수 있어요')
  },
  settle: (t) => {
    const m = monthIn(trimSay(t)) ?? (/^(\d{1,2})$/.test(trimSay(t)) ? Number(trimSay(t)) : null)
    return m && m >= 1 && m <= 12 ? { value: `${m}월` } : unread('몇 월인지 읽지 못했어요')
  },
  tax: (t, _r, today) => {
    const [no, yes] = [NONE.test(t) || /(?:밀린|체납|연체).{0,6}없|완납|다\s*(?:냈|내고)|없(?:고|습|어|음)/.test(t), YES.test(t) || /\d|분납|나눠\s*내|조금|밀렸|밀려|연체|못\s*(?:냈|내)/.test(t)]
    if (no && !/\d|있|밀렸|밀려/.test(t)) return { value: `없다고 하심(${md(today)})`, show: '없다고 하심' }
    if (yes && !no) return { value: `있다고 하심(${md(today)}) — ${trimSay(t).slice(0, 80)}`, show: '있다고 하심', note: '' }
    return unread('있는지 없는지 읽지 못했어요')
  },
  loan: (t, _r, today) => {
    if (NONE.test(t) && !/\d/.test(t)) return { value: `없다고 하심(${md(today)})`, show: '없다고 하심' }
    const v = trimSay(t).slice(0, 120)
    return v.length >= 2 && !/^(?:네|예|있)$/.test(v) ? { value: `${v}(${md(today)})`, show: v } : unread('어느 기관에서 얼마인지까지 여쭤봐 주세요')
  },
  credit: (t) => {
    const ns = [...t.matchAll(/(?<!\d)([3-9]\d{2}|1000)(?!\d)/g)]
    if (ns.length === 1 && /점\s*대|[~∼]|이상|이하|넘|초반|후반|중반/.test(t)) return unread('몇 점대라고 하셨어요 — 정확한 점수를 여쭤봐 주세요')
    if (!ns.length || ns.length > 2) return unread('몇 점인지 읽지 못했어요')
    const named = [...t.matchAll(/(nice|나이스|kcb|올크레딧|케이씨비)\D{0,8}([3-9]\d{2}|1000)(?!\d)/gi)].map((m) => `${/nice|나이스/i.test(m[1]) ? 'NICE' : 'KCB'} ${m[2]}점`)
    if (ns.length === 2 && named.length !== 2) return unread('점수가 둘이에요 — 나이스인지 올크레딧인지 적어 주세요')
    return { value: named.length ? named.join(' · ') : `${ns[0][1]}점` }
  },
  rights: (t) => {
    if (NONE.test(t) && !/벤처|이노비즈|메인비즈|특허|여성|iso/i.test(t)) return { value: '없음', show: '없다고 하심', sure: true }
    const names = RIGHTS.filter(([, re]) => re.test(t)).map(([n]) => n)
    const patent = /특허(?:권)?\s*(?:등록\s*)?(\d{1,3}|한|두|세|네)\s*(?:개|건)/.exec(t)?.[1]
    const count = patent ? ({ 한: '1', 두: '2', 세: '3', 네: '4' }[patent] ?? patent) : ''
    if (!names.length && !/특허/.test(t)) return unread('어떤 인증인지 읽지 못했어요')
    const soon = /준비|신청\s*중|출원|예정|하려|만료|끝났|지났|없|아직/.test(t)
    const value = [names.length ? `c:${names.join(', ')}` : '', /특허/.test(t) ? `p:${count ? `${count}건` : '있음'}` : ''].filter(Boolean).join('|')
    return { value, show: [...names, ...(/특허/.test(t) ? [`특허 ${count ? `${count}건` : '있음'}`] : [])].join(' · '), ...(soon ? { sure: false, note: '이미 받은 것인지, 준비 중이거나 끝난 것인지 봐 주세요' } : {}) }
  },
  hire: (t, _r, today) => {
    const heard = hireHeard(t, today)
    if (heard.length) return { value: 'heard', show: heard.map((h) => h.label).join(' · '), sure: heard.every((h) => !!h.plan && !h.keep && !h.step), note: heard.every((h) => !!h.plan && !h.keep && !h.step) ? '' : '계획이 맞는지 봐 주세요' }
    if (NONE.test(t) || /계획\s*(?:은|이)?\s*없|안\s*(?:뽑|해)/.test(t)) return { value: 'no', show: '계획 없음' }
    if (/^(?:네|예|넵|응|있습니다|있어요|있음|있)[\s.!~]*$/.test(t)) return { value: 'yes', show: '계획 있음 — 언제 몇 명인지는 만나서' }
    return unread('언제 몇 명인지 읽지 못했어요')
  },
  mail: (t) => {
    const v = tidyEmail(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(t)?.[0] ?? '')
    return v ? { value: v } : unread('이메일 주소를 찾지 못했어요')
  },
}

const RIGHTS: readonly [string, RegExp][] = [
  ['벤처기업', /벤처/],
  ['이노비즈', /이노비즈|innobiz/i],
  ['메인비즈', /메인비즈|mainbiz/i],
  ['여성기업', /여성\s*기업/],
  ['장애인기업', /장애인\s*기업/],
  ['사회적기업', /사회적\s*기업/],
  ['소부장', /소부장|소재\s*[·,]?\s*부품\s*[·,]?\s*장비/],
  ['뿌리기업', /뿌리\s*기업/],
  ['ISO 9001', /iso\s*-?\s*9001/i],
  ['ISO 14001', /iso\s*-?\s*14001/i],
  ['ISO 45001', /iso\s*-?\s*45001/i],
]

const HIRES: ReadonlySet<string> = new Set(['hireYouth', 'hireSenior', 'hireWoman', 'hireDisabled', 'hireAny'])
/** 채용 계획 — 상담에서 들은 말과 같은 읽기(질문이 '뽑으실 계획' 이라 '3월에 청년 2명' 만 적어도 된다) */
function hireHeard(t: string, today: string): TalkAnswer[] {
  const only = (s: string) => talkAnswers(s, today).filter((a) => HIRES.has(a.key) && a.a === 'yes')
  const bare = trimSay(t)
  const short = /\d|[한두세네]\s*명/.test(bare) && !/뽑|채용|구하/.test(bare) && bare.length <= 24
  return only(short ? `${bare} 뽑을 계획입니다` : t)
}

/** 한 칸 읽기 — 사람이 고쳐 적은 글도 같은 읽기로 */
export function readFactAnswer(key: FactAskKey, said: string, record: ClientOpsRecord, today: string): Pick<FactPick, 'said' | 'value' | 'show' | 'sure' | 'note'> {
  const t = scrubSecrets(String(said ?? '').replace(/\s+/g, ' ').trim())
  const blank = { said: t, value: '', show: '', sure: false }
  if (!t) return { ...blank, note: '' }
  if (/주민등록번호는 넣지 않음/.test(t)) return { ...blank, note: '주민등록번호가 섞여 있어 지웠어요 — 생년월일만 적어 주세요' }
  if (DUNNO.test(t) && !/\d/.test(t)) return { ...blank, note: '모르겠다고 하셨어요' }
  const r = READ[key](t, record, today)
  if (!r.value) return { ...blank, note: r.note ?? '읽지 못했어요' }
  return { said: t, value: r.value, show: r.show ?? r.value, sure: r.sure !== false, note: r.note ?? '' }
}

export interface FactsReply {
  picks: FactPick[]
  /** 어느 번호에도 안 들어간 줄 — 메모에는 남는다 */
  leftover: string
  /** 번호 없이 차례로 나눴거나 번호가 헷갈린다 — 모두 꺼 두고 봐 달라고 한다 */
  unsure: boolean
  /** 하나도 못 나눴다 */
  none: boolean
}

/** 답장 → 번호마다. 처음 보낸 번호 차례(asked.keys)로 읽는다 */
export function readFactsReply(reply: string, asked: Pick<FactsAsked, 'keys'>, record: ClientOpsRecord, today: string): FactsReply {
  const asks = asked.keys.map((key) => ({ key, text: askOf(key, today)?.say ?? key }))
  const r = splitReply(scrubSecrets(reply), asks)
  const picks = r.picks.flatMap((p): FactPick[] => {
    const key = p.key as FactAskKey
    const read = readFactAnswer(key, p.answer, record, today)
    return [{ key, no: asked.keys.indexOf(key) + 1, label: askOf(key, today)?.label ?? key, ...read, sure: read.sure && !r.unsure }]
  })
  return { picks, leftover: r.leftover, unsure: r.unsure, none: picks.length === 0 }
}

/* ------------------------------------------------------------------ */
/* 저장                                                                 */
/* ------------------------------------------------------------------ */

const FACT_OF: Partial<Record<FactAskKey, string>> = { biz: 'businessNumber', start: 'establishedAt', where: 'businessAddress', staff: 'employeeCount', birth: 'representativeBirth', sales: 'revenue' }
const CUSTOM_OF: Partial<Record<FactAskKey, string>> = { settle: '결산월', tax: ARREARS_LABEL, loan: LOAN_LABEL, credit: '대표 신용점수' }

/** 지금 칸에 이미 있는 값 — 여쭌 뒤에 서류로 들어왔거나 누가 적었다 */
export function factHeld(record: ClientOpsRecord, key: FactAskKey): { text: string; firm: boolean } | null {
  const fact = FACT_OF[key]
  if (fact) {
    const f = readFact(record, fact)
    if (!f?.value?.trim()) return null
    return { text: f.display || f.value, firm: f.status === 'confirmed' || !(f.source === 'manual' || f.source === 'meeting' || !f.source) }
  }
  const text = CUSTOM_OF[key] ? customFactValue(record, CUSTOM_OF[key]!) : key === 'what' ? (record.industry || record.businessItem || '') : key === 'mail' ? (record.contactEmail ?? '') : key === 'rights' ? [usableFactValue(record, 'certifications'), usableFactValue(record, 'patents')].filter(Boolean).join(' · ') : ''
  return text.trim() ? { text: text.trim(), firm: false } : null
}

const withCustom = (r: ClientOpsRecord, label: string, value: string): ClientOpsRecord => {
  const had = r.customFields.find((f) => f.label.trim() === label)
  return withCustomField(r, { ...(had ? { id: had.id } : {}), group: had?.group ?? 'identity', label, value })
}

/** 켠 것만 기록에 — 서류로 확인된 값은 건드리지 않는다. got = 이 질문에 답장이 왔다 */
export function withFactPicks(record: ClientOpsRecord, picks: readonly Pick<FactPick, 'key' | 'value' | 'said'>[], ctx: { today: string; at: string; askedId?: string }): ClientOpsRecord {
  let r = record
  for (const p of picks) {
    if (!p.value || factHeld(r, p.key)?.firm) continue
    const fact = FACT_OF[p.key]
    if (p.key === 'sales') {
      const [won, asOf] = p.value.split('|')
      r = withFactValue(r, 'revenue', won, { source: 'meeting', asOf, now: ctx.at })
    } else if (fact) r = withFactValue(r, fact, p.value, { source: 'meeting', now: ctx.at })
    else if (CUSTOM_OF[p.key]) r = withCustom(r, CUSTOM_OF[p.key]!, p.value)
    else if (p.key === 'what') r = { ...r, industry: p.value }
    else if (p.key === 'mail') r = { ...r, contactEmail: p.value }
    else if (p.key === 'rights' && p.value === '없음') r = { ...r, decided: { ...(r.decided ?? {}), [NO_RIGHTS]: { a: 'yes' as const, at: ctx.at } } }
    else if (p.key === 'rights') {
      for (const part of p.value.split('|')) {
        if (part.startsWith('c:')) r = withFactValue(r, 'certifications', part.slice(2), { source: 'meeting', now: ctx.at })
        if (part.startsWith('p:')) r = withFactValue(r, 'patents', part.slice(2), { source: 'meeting', now: ctx.at })
      }
    } else if (p.key === 'hire') {
      if (p.value === 'heard') for (const h of hireHeard(p.said, ctx.today)) r = withHeardPlan(h.keep ? r : withScenarioAnswer(r, h.key, h.a, ctx.at), h, ctx.at)
      else r = withScenarioAnswer(r, 'hireAny', p.value === 'yes' ? 'yes' : 'no', ctx.at)
    }
  }
  return ctx.askedId ? { ...r, decided: { ...(r.decided ?? {}), [`got:${ctx.askedId}`]: { a: 'yes' as const, at: ctx.at } } } : r
}

/** 업무 일기 한 줄 — 답장 그대로(번호와 질문을 붙여). 못 읽은 답도 여기에는 남는다 */
export function factsMemo(reply: FactsReply, raw: string): string {
  const lines = reply.picks.map((p) => `${p.no}. ${p.label} — ${scrubSecrets(p.said)}`)
  const rest = reply.none ? scrubSecrets(raw.trim()).slice(0, 1500) : reply.leftover.trim()
  return ['회사 정보를 여쭌 답장', ...lines, ...(rest ? [rest] : [])].join('\n')
}
