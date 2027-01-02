/**
 * D-1123 빈 칸 한 통으로 여쭙기 — 회사 정보가 비어 있으면 추천 · 안내 · 일정이 거의 나오지 않는다.
 *
 *   ① 아직 모르는 것만 골라 번호를 붙여 한 통으로(사업자등록증 한 장이면 안 적어도 되는 것은 앞쪽에 모아 그렇다고 알린다)
 *   ② [보냈어요] — 무엇을 몇 번으로 여쭸는지가 열쇠(`facts:<보낸 날>@biz+start+…`)에 남는다. 답장의 번호는 보낸 그때의 번호다
 *   ③ 답장을 그대로 붙여 넣으면 번호마다 나눠 읽는다(`askFactsRead.ts`) — **또렷한 것만 켠 채**, 헷갈리는 것은 끈 채 까닭과 함께, 못 읽은 것은 비워 둔다
 *   ④ 사람이 본 뒤에 저장. 서류로 확인된 값은 대표님 말씀으로 바꾸지 않는다
 *
 * 지키는 것 — 보내지 않는다(복사 · 문자 열기까지) · 주민등록번호 · 비밀번호는 읽기 전에 지운다 · 답장을 AI 에 보내지 않는다 ·
 * 고객 글에 까닭(무엇을 판정하려고)을 쓰지 않는다 · 금액 · 가능성을 말하지 않는다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { contractStageOf } from '../types/clientOps'
import { addDaysLocal } from './clientOpsNextAction'
import { businessTypeOf } from './clientOrder'
import { customFactValue, readFact, usableFactValue } from './customerFacts'
import { customerWho } from './customerWho'
import { isMeetingAppt } from './apptKind'
import { awaitedNames, hasDocNamed } from './docRequests'
import { settleMonthOf } from './fiscalMonth'
import type { OutboundNotice } from './outbound'
import { noShares } from './yearDates'
import { ARREARS_LABEL, LOAN_LABEL } from './saidArrears'
import { scenarioAnswer } from './scenarioAnswers'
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
export const NO_RIGHTS = 'none:rights'
/** 한 통에 이보다 많이는 못 켠다 */
export const ASK_MAX = 9

export const askOf = (key: FactAskKey, today: string): FactAsk | null => blankAsks({ companyName: '(주)빈칸', customFields: [], shareholderRegister: [] } as unknown as ClientOpsRecord, today).find((a) => a.key === key) ?? null
const KEYS: readonly FactAskKey[] = ['biz', 'start', 'where', 'what', 'staff', 'sales', 'rights', 'settle', 'birth', 'tax', 'loan', 'credit', 'hire', 'mail']

/** '1 ~ 3번' · '1 · 3번' */
function numbersText(ns: readonly number[]): string {
  if (ns.length > 2 && ns.every((n, i) => i === 0 || n === ns[i - 1] + 1)) return `${ns[0]} ~ ${ns[ns.length - 1]}번`
  return `${ns.join(' · ')}번`
}

/** 카톡 · 문자 글 — 번호는 켠 차례대로(다시 여쭐 때는 처음 보낸 번호 그대로) */
export function askFactsText(record: ClientOpsRecord, asks: readonly { key: FactAskKey; say: string; card: boolean; no?: number }[], opts: { sender?: string; today: string; again?: boolean }): string {
  const list = asks.map((a, i) => ({ ...a, no: a.no ?? i + 1 }))
  const meet = record.nextActionDueDate && record.nextActionDueDate > opts.today && isMeetingAppt(record.nextAction) ? record.nextActionDueDate : ''
  const day = meet ? `${Number(meet.slice(5, 7))}월 ${Number(meet.slice(8, 10))}일(${'일월화수목금토'[new Date(`${meet}T00:00:00`).getDay()]})` : ''
  const signed = contractStageOf(record.status) === 'signed'
  const why = opts.again
    ? `지난번에 여쭌 것 가운데 ${list.length === 1 ? '한 가지만' : `${list.length}가지만`} 더 여쭙니다. 번호 옆에 짧게 답해 주시면 됩니다.`
    : `${day ? `${day}에 뵙기 전에 미리 살펴보려고` : signed ? '챙겨 드릴 것을 빠뜨리지 않으려고' : '대표님 회사에 맞는 것을 미리 살펴보려고'} ${list.length === 1 ? '한 가지' : '몇 가지'} 여쭙니다. 번호 옆에 짧게 답해 주시면 됩니다.`
  // 사업자등록증을 이미 받았거나 부탁해 둔 곳에는 또 말하지 않는다
  const hasCard = hasDocNamed(record, '사업자등록증', opts.today) || awaitedNames(record, ['사업자등록증']).length > 0
  const card = hasCard ? [] : list.filter((a) => a.card).map((a) => a.no)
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

/** nth = 같은 날 몇 번째로 여쭌 것인가 — 번호 차례가 다른 두 글을 가른다 */
export const factsNoticeKey = (on: string, keys: readonly FactAskKey[], nth = 1): string => `facts:${on}@${nth > 1 ? `${nth}.` : ''}${keys.join('+')}`
const KEY_RE = /^facts:(\d{4}-\d{2}-\d{2})@(?:(\d{1,2})\.)?(.+)$/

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
  let best: (FactsAsked & { nth: number }) | null = null
  for (const [id, last] of Object.entries(record.notices ?? {})) {
    const m = KEY_RE.exec(id)
    if (!m) continue
    const keys = m[3].split('+').filter(isAskKey)
    const nth = Number(m[2] ?? 1)
    if (!keys.length || (best && (best.on > m[1] || (best.on === m[1] && best.nth >= nth)))) continue
    // 답장을 넣은 뒤 남은 것을 다시 여쭸으면('no') 다시 기다린다
    best = { id, on: m[1], last, keys, nth, got: record.decided?.[`got:${id}`]?.a === 'yes' }
  }
  if (!best) return null
  const { nth: _nth, ...asked } = best
  return asked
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
  const same = Object.keys(record.notices ?? {}).flatMap((k) => {
    const m = KEY_RE.exec(k)
    return m && m[1] === today ? [{ id: k, nth: Number(m[2] ?? 1), keys: m[3] }] : []
  })
  const top = same.sort((a, b) => b.nth - a.nth)[0]
  const id = again ? again.id : top && top.keys === keys.join('+') ? top.id : factsNoticeKey(today, keys, top ? top.nth + 1 : 1)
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
