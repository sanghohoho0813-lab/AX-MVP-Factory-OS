/**
 * D-1110 인증 · 확인서 · 특허가 끊기기 전에.
 *
 * 받아 드린 인증은 3년 · 2년이면 끝난다. 그런데 다시 신청하는 때는 끝나기 한참 전이다 — 벤처기업확인은 만료 140일 전까지, 이노비즈 · 메인비즈는 35일 전까지.
 * 만료일만 알리면 이미 늦다. 특허는 해마다 연차료를 내야 하고, 여섯 달을 넘기면 권리가 없어진다. 고객은 대부분 잊고 있다가 끊긴 뒤에 안다.
 *
 *  - 기준은 이 표와 `certification/rules/renewalRules` 두 곳뿐(고시 · 법령 원문으로 확인). 확인하지 못한 확인서(중소기업확인서처럼 해마다 새로 받는 것 · 뿌리기업 …)는 여기 넣지 않는다 — 서류 만료 알림이 그대로 챙긴다.
 *  - 날짜는 회사 정보 · 서류함에 적힌 것만. 모르면 지어내지 않고 여쭙는다.
 *  - 연차료를 냈는지는 우리가 모른다 — 미리 알려 드린 적이 없는 지난 해 몫을 '안 내셨다' 고 하지 않는다.
 *  - 고객 글에 금액 · 판정 · '저희가 신청해 드립니다' 0. 특허는 변리사의 일이다(D-1097).
 * 순수 함수 · 규칙 글(AI 아님).
 */
import { RENEWAL_RULES, type RenewalRule } from '../certification/rules/renewalRules'
import { josa } from '../lib/josa'
import { contractStageOf, type ClientOpsRecord, type CustomProfileField } from '../types/clientOps'
import { allDocumentMetas } from './clientOpsDocuments'
import { CUSTOM_FACT_PREFIX, customFactEntries, usableFactValue } from './customerFacts'
import { leftAs } from './leftClient'

export type KeepKind = 'venture' | 'innobiz' | 'mainbiz' | 'women' | 'direct' | 'iso9001' | 'iso14001' | 'iso45001' | 'patent' | 'utility' | 'design' | 'trademark'

/** 원문을 확인한 날 */
export const KEEP_CHECKED_ON = '2027-01-01'

interface KeepRule {
  /** 고객에게 부르는 이름 */
  label: string
  /** 회사 정보 칸 · 서류 칸 · 보유 인증 글에서 찾는 이름 */
  re: RegExp
  /** 회사 정보에 새로 적을 때의 칸 이름 */
  field: string
  /** 해마다 내는 것(연차료) — term 은 출원일부터 몇 년까지 가나 */
  yearly?: { term: number }
  /** 등록일부터 몇 년(상표) */
  years?: number
  /** 며칠 전부터 알리나 */
  ahead: number
  /** 만료 며칠 전부터 신청할 수 있나 · 달로 세는 것 */
  openDays?: number
  openMonths?: number
  /** 이어지려면 만료 며칠 전까지 신청하나(0 = 만료일까지) */
  byDays: number
  graceDays?: number
  graceMonths?: number
  law: string
  url: string
}

const biz = (r: RenewalRule): Pick<KeepRule, 'openDays' | 'byDays' | 'graceDays'> => ({ openDays: r.openDays, byDays: r.byDays ?? 0, ...(r.graceDaysAfter ? { graceDays: r.graceDaysAfter } : {}) })
const LAW = 'https://www.law.go.kr'
const ISO_KEEP = { ahead: 120, byDays: 0, law: '인증기관 갱신심사 일정(3년)', url: '' }
const YEARLY = { ahead: 60, byDays: 0, graceMonths: 6, url: `${LAW}/법령/특허료등의징수규칙` }

/** 새 벤처 확인 기준(2027-02-21 시행) — 그 전이어도 두 기준 모두에 맞는 140일 전을 말한다 */
const VENTURE = RENEWAL_RULES.venture!.dated!.find((x) => x.from)!

export const KEEP_RULES: Record<KeepKind, KeepRule> = {
  venture: { label: '벤처기업확인서', re: /^벤처(?!\s*(?:투자|캐피탈))/, field: '벤처기업', ahead: VENTURE.noticeDays, openMonths: 6, byDays: VENTURE.byDays ?? 140, law: '벤처기업확인요령 제19조(고시 제2026-68호)', url: `${LAW}/LSW/admRulLsInfoP.do?admRulSeq=2100000284090` },
  innobiz: { label: '이노비즈 확인서', re: /이노\s*비즈|inno-?\s*biz|기술\s*혁신형/i, field: '이노비즈', ahead: 110, ...biz(RENEWAL_RULES.innobiz!.rule), law: '기술혁신형 중소기업 운영규정 제15조', url: 'https://www.innobiz.net/' },
  mainbiz: { label: '메인비즈 확인서', re: /메인\s*비즈|main-?\s*biz|경영\s*혁신형/i, field: '메인비즈', ahead: 110, ...biz(RENEWAL_RULES.mainbiz!.rule), law: '경영혁신형 중소기업 운영규정 제15조', url: 'https://www.smes.go.kr/mainbiz/' },
  women: { label: '여성기업 확인서', re: /^여성\s*기업/, field: '여성기업', ahead: 45, openMonths: 1, byDays: 0, law: '여성기업 확인요령 제8조', url: `${LAW}/LSW/admRulLsInfoP.do?admRulSeq=2100000255274` },
  direct: { label: '직접생산확인증명서', re: /^직접\s*생산/, field: '직접생산확인', ahead: 45, openDays: 30, byDays: 0, law: '판로지원법 시행규칙 제5조 · 공공구매종합정보망 안내', url: 'https://www.smpp.go.kr/' },
  iso9001: { label: 'ISO 9001 인증서', re: /ISO\s*9001/i, field: 'ISO 9001', ...ISO_KEEP },
  iso14001: { label: 'ISO 14001 인증서', re: /ISO\s*14001/i, field: 'ISO 14001', ...ISO_KEEP },
  iso45001: { label: 'ISO 45001 인증서', re: /ISO\s*45001/i, field: 'ISO 45001', ...ISO_KEEP },
  patent: { label: '특허', re: /^특허(?!\s*(?:출원|법인|사무소|우선|전략))/, field: '특허', yearly: { term: 20 }, ...YEARLY, law: '특허법 제79조 · 제81조 · 특허료 등의 징수규칙 제8조' },
  utility: { label: '실용신안', re: /^실용\s*신안/, field: '실용신안', yearly: { term: 10 }, ...YEARLY, law: '실용신안법 제22조 · 특허료 등의 징수규칙 제8조' },
  design: { label: '디자인', re: /^디자인(?:\s*(?:등록|권)|\s*\d|$)/, field: '디자인', yearly: { term: 20 }, ...YEARLY, law: '디자인보호법 제91조 · 특허료 등의 징수규칙 제8조' },
  trademark: { label: '상표', re: /^상표/, field: '상표', years: 10, ahead: 180, openMonths: 12, byDays: 0, graceMonths: 6, law: '상표법 제83조 · 제84조', url: `${LAW}/법령/상표법` },
}
const KINDS = Object.keys(KEEP_RULES) as KeepKind[]

/* ------------------------------------------------------------------ */
/* 날짜                                                                  */
/* ------------------------------------------------------------------ */

const DAY = /^\d{4}-\d{2}-\d{2}$/
const realDay = (y: number, m: number, d: number): string => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ''
}
const addDays = (ymd: string, n: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
/** n 달 뒤(앞) 같은 날 — 그 달에 그 날이 없으면 말일 */
const addMonths = (ymd: string, n: number): string => {
  const [y, m, d] = ymd.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
const between = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

const YMD = '(20\\d{2})\\s*[-./년]\\s*(\\d{1,2})\\s*[-./월]\\s*(\\d{1,2})\\s*일?'
const pick = (re: RegExp, text: string): string => {
  const m = re.exec(text)
  return m ? realDay(Number(m[1]), Number(m[2]), Number(m[3])) : ''
}
const UNTIL = new RegExp(`${YMD}\\s*(?:까지|만료)`)
const UNTIL_RANGE = new RegExp(`(?:~|-\\s+)\\s*${YMD}`)
const UNTIL_WORD = new RegExp(`(?:만료일?|유효기간)\\s*[:：]?\\s*${YMD}`)
const REG = new RegExp(`등록일?\\s*[:：]?\\s*${YMD}`)
const REG_AFTER = new RegExp(`${YMD}\\s*(?:에\\s*)?등록`)
const FILED = new RegExp(`출원일?\\s*[:：]?\\s*${YMD}`)
/** '연차료 2029-03-05분까지 냄' — 낸 데까지(서류 만료로 읽히지 않게 '분까지' 로 적는다) */
const PAID = new RegExp(`연차료\\s*${YMD}\\s*분까지`)
const NONE = /^(없음|아니오|아니요|미보유|해당\s*없음|-)$/

/* ------------------------------------------------------------------ */
/* 가지고 계신 것                                                          */
/* ------------------------------------------------------------------ */

export interface KeepRight {
  /** 'venture' · 'patent-10-1234567' */
  id: string
  kind: KeepKind
  /** 고객에게 부르는 이름 — '특허 제10-1234567호' */
  name: string
  /** 날짜를 적는 회사 정보 칸 이름 */
  field: string
  /** 끝나는 날(상표는 등록일에서 셈) — 모르거나 해마다 내는 것이면 '' */
  until: string
  regOn: string
  filedOn: string
  /** 연차료를 낸 데까지 — 모르면 '' */
  paidTo: string
}

const kindOf = (name: string): KeepKind | null => KINDS.find((k) => KEEP_RULES[k].re.test(name.trim())) ?? null
/** 화면 한 줄 — 다음에 할 일(창 · 말이 같은 글) */
export function keepWhen(d: KeepDue, today: string): string {
  const say = (x: string): string => `${x.slice(0, 4) === today.slice(0, 4) ? '' : `${x.slice(0, 4)}년 `}${Number(x.slice(5, 7))}월 ${Number(x.slice(8, 10))}일`
  if (d.year) return d.ends < today ? `${d.year}년차 연차료 · ${say(d.graceOn)}까지는 더 내고 낼 수 있어요` : `${say(d.ends)} 전까지 ${d.year}년차 연차료`
  if (d.done) return `${say(d.ends)}까지 · 다시 신청하셨어요`
  if (d.ends < today) return `${say(d.ends)}에 끝났어요${d.graceOn && today <= d.graceOn ? ` · ${say(d.graceOn)}까지 연장 신청` : ''}`
  if (d.by === d.ends) return `${say(d.ends)}까지`
  return today > d.by ? `${say(d.ends)}까지 · 신청할 날이 지났어요` : `${say(d.by)}까지 다시 신청해야 이어져요`
}
/** 서류 칸 이름이 여기서 챙기는 인증 · 확인서인가 */
export const isKeepDoc = (label: string): boolean => kindOf(label.replace(/\s*\(\d+\)$/, '')) !== null
const numbersIn = (text: string): string[] => [...new Set((text.match(/\d[\d-]+\d/g) ?? []).filter((t) => /^\d{2}-\d{7}(?:-\d{2}){0,2}$/.test(t)).map((t) => t.slice(0, 10)))]
const isManyKind = (k: KeepKind): boolean => Boolean(KEEP_RULES[k].yearly) || k === 'trademark'

/** 업체 기록에서 읽은 인증 · 확인서 · 산업재산권 — 같은 것은 가장 늦게 끝나는 것 하나 */
export function keepRights(record: ClientOpsRecord): KeepRight[] {
  const out = new Map<string, KeepRight>()
  const put = (kind: KeepKind, field: string, text: string, printed = ''): void => {
    const rule = KEEP_RULES[kind]
    const nos = isManyKind(kind) ? numbersIn(`${field} ${text}`) : []
    // 한 칸에 여러 건을 적어 두었으면 번호마다 그 뒤의 글만 본다
    const parts = nos.length > 1 ? nos.map((n, i) => ({ no: n, text: text.slice(Math.max(0, text.indexOf(n)), nos[i + 1] ? text.indexOf(nos[i + 1]) : undefined) })) : [{ no: nos[0] ?? '', text }]
    for (const p of parts) {
      const regOn = isManyKind(kind) ? pick(REG, p.text) || pick(REG_AFTER, p.text) : ''
      const until = rule.yearly ? '' : printed || pick(UNTIL, p.text) || pick(UNTIL_WORD, p.text) || pick(UNTIL_RANGE, p.text) || (rule.years && regOn ? addMonths(regOn, rule.years * 12) : '')
      const id = p.no ? `${kind}-${p.no}` : kind
      const made: KeepRight = { id, kind, name: p.no ? `${rule.label} 제${p.no}호` : rule.label, field, until, regOn, filedOn: isManyKind(kind) ? pick(FILED, p.text) : '', paidTo: rule.yearly ? pick(PAID, p.text) : '' }
      const cur = out.get(id)
      // 날짜를 아는 쪽 · 더 늦게 끝나는 쪽
      if (!cur || (!cur.until && !cur.regOn && (made.until || made.regOn)) || (made.until && made.until > cur.until)) out.set(id, { ...made, ...(cur && !made.field ? { field: cur.field } : {}) })
    }
  }
  for (const [k, v] of customFactEntries(record)) {
    const field = k.slice(CUSTOM_FACT_PREFIX.length)
    const kind = kindOf(field)
    if (kind && !NONE.test(v.trim())) put(kind, field, v)
  }
  for (const m of allDocumentMetas(record)) {
    const st = record.documents?.[m.key]
    const kind = st?.received ? kindOf(m.label.replace(/\s*\(\d+\)$/, '')) : null
    if (!kind || !st || KEEP_RULES[kind].yearly) continue
    // 서류에 찍힌 유효기간만 — 발급일에서 어림한 날은 쓰지 않는다
    if (typeof st.validUntil === 'string' && DAY.test(st.validUntil)) put(kind, '', '', st.validUntil)
  }
  for (const text of [usableFactValue(record, 'certifications'), usableFactValue(record, 'patents')]) {
    if (!text.trim() || NONE.test(text.trim())) continue
    for (const part of text.split(/[,/\n]|\s·\s/)) {
      const kind = kindOf(part.trim())
      // 번호 있는 특허 칸이 이미 있으면 '특허 2건' 같은 글을 하나 더 세지 않는다
      if (kind && !out.has(kind) && ![...out.values()].some((r) => r.kind === kind)) put(kind, '', part)
    }
  }
  return [...out.values()].map((r) => (r.field ? r : { ...r, field: r.id.includes('-') ? `${KEEP_RULES[r.kind].field} ${r.id.slice(r.kind.length + 1)}` : KEEP_RULES[r.kind].field }))
}

/** 날짜를 몰라 챙기지 못하는 것 — 여쭤볼 것 */
export const keepUnknown = (record: ClientOpsRecord): KeepRight[] => keepRights(record).filter((r) => (KEEP_RULES[r.kind].yearly ? !r.regOn : !r.until))

/* ------------------------------------------------------------------ */
/* 다음에 챙길 날                                                          */
/* ------------------------------------------------------------------ */

export type KeepStage = 'ready' | 'last' | 'late'

export interface KeepDue {
  right: KeepRight
  /** 보낸 표시 · 답의 열쇠 — 'keep:venture@2029-03-01' */
  id: string
  /** 만료일 · 연차료를 내는 마지막 날 */
  ends: string
  /** 신청할 수 있는 첫날(정해진 것이 없으면 '') */
  openOn: string
  /** 이어지려면 이날까지 */
  by: string
  /** 지나서도 되는 마지막 날(없으면 '') */
  graceOn: string
  /** 알리기 시작하는 날 */
  from: string
  /** 몇 년차분(연차료) */
  year?: number
  /** 신청했다 · 냈다고 답했다 */
  done: boolean
}

type Kept = Pick<ClientOpsRecord, 'notices' | 'decided'>
/** 신청했는지 · 냈는지 답의 열쇠 */
export const keepAskId = (dueId: string): string => `ask:${dueId}`
const NOTICE = (id: string, stage: KeepStage | 'new'): string => (stage === 'ready' ? id : `${id}#${stage}`)
const sentOn = (r: Kept, id: string): string => ['', '#last', '#late', '#new'].map((t) => r.notices?.[`${id}${t}`] ?? '').sort().pop() ?? ''
/** 끝난 지 이만큼 지나면 여기서는 그만 말한다(지난해 것이 계속 뜨지 않게) */
const LATE_DAYS = 45

/** 권리 하나에서 지금 챙길 날 하나 */
function dueOf(record: ClientOpsRecord, r: KeepRight, today: string): KeepDue | null {
  const rule = KEEP_RULES[r.kind]
  const make = (ends: string, year?: number): KeepDue => {
    const id = `keep:${r.id}@${ends}`
    return {
      right: r,
      id,
      ends,
      openOn: rule.openMonths ? addMonths(ends, -rule.openMonths) : rule.openDays ? addDays(ends, -rule.openDays) : '',
      by: addDays(ends, -rule.byDays),
      graceOn: rule.graceMonths ? addMonths(ends, rule.graceMonths) : rule.graceDays ? addDays(ends, rule.graceDays) : '',
      from: addDays(ends, -rule.ahead),
      ...(year ? { year } : {}),
      done: record.decided?.[keepAskId(id)]?.a === 'yes',
    }
  }
  if (!rule.yearly) return r.until ? make(r.until) : null
  if (!r.regOn) return null
  // 처음 세 해 몫은 등록할 때 낸다 — 4년차분부터 등록한 날에 맞춰 해마다
  for (let n = 3; n < 20; n += 1) {
    const ends = addMonths(r.regOn, n * 12)
    if (r.filedOn && ends >= addMonths(r.filedOn, rule.yearly.term * 12)) return null
    if (r.paidTo && ends <= r.paidTo) continue
    const d = make(ends, n + 1)
    if (d.done) continue
    // 지난 몫은 우리가 미리 알려 드린 것만(특허사무소에서 내고 있을 수 있다)
    if (ends < today && !(sentOn(record, d.id) && today <= d.graceOn)) continue
    return d
  }
  return null
}

/** 가지고 계신 것마다 다음에 챙길 날 — 이른 차례. 날짜를 모르는 것 · 끝난 지 오래된 것은 뺀다 */
export function keepDues(record: ClientOpsRecord, today: string): KeepDue[] {
  return keepRights(record)
    .flatMap((r) => dueOf(record, r, today) ?? [])
    .filter((d) => d.ends >= addDays(today, -LATE_DAYS) || (d.graceOn !== '' && d.graceOn >= today))
    .sort((a, b) => (a.done === b.done ? a.by.localeCompare(b.by) || a.id.localeCompare(b.id) : a.done ? 1 : -1))
}

/** 지금 어느 때인가 — 아직 이르면 null */
export function keepStage(d: KeepDue, today: string): KeepStage | null {
  if (today > d.ends) return 'late'
  if (today >= addDays(d.by, -14)) return 'last'
  return today >= d.from ? 'ready' : null
}

/* ------------------------------------------------------------------ */
/* 고객에게 한 통                                                          */
/* ------------------------------------------------------------------ */

const say = (d: string, today: string): string => `${d.slice(0, 4) === today.slice(0, 4) ? '' : `${d.slice(0, 4)}년 `}${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
const md = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 글 한 줄 — 적힌 날과 공식 기준만 */
function keepLine(d: KeepDue, stage: KeepStage, today: string): string {
  const { kind, name } = d.right
  const rule = KEEP_RULES[kind]
  if (rule.yearly) {
    const what = `다음 1년 치 연차료(${d.year}년차분)`
    return stage === 'late'
      ? `${name} — ${what}는 ${say(d.ends, today)}까지였습니다. 내셨는지 확인 부탁드립니다. 아직이시면 ${say(d.graceOn, today)}까지는 조금 더 내고 낼 수 있지만, 그 뒤에는 권리가 없어집니다.`
      : `${name} — ${what}를 ${say(d.ends, today)} 전까지 내셔야 합니다.`
  }
  const ends = say(d.ends, today)
  if (stage === 'late') {
    const back = d.graceOn && today <= d.graceOn ? `아직이시면 ${say(d.graceOn, today)}까지는 ${kind === 'trademark' ? '갱신을 신청하실' : '연장을 신청하실'} 수 있습니다.` : '아직이시면 처음 받을 때처럼 새로 신청하셔야 합니다.'
    return `${name} — ${ends}에 끝난 것으로 적혀 있습니다. 이미 다시 받으셨으면 새 ${kind === 'trademark' ? '등록증' : '증서'}를 보내 주세요. ${back}`
  }
  if (kind.startsWith('iso')) return `${name} — ${ends}까지입니다. 갱신심사를 그 전에 마치셔야 하니 인증기관과 심사 날짜를 먼저 잡으셔야 합니다.`
  if (kind === 'trademark') return `${name} — ${ends}까지입니다. 갱신을 신청하시면 10년 더 이어집니다${d.openOn <= today ? '(지금 신청하실 수 있습니다)' : `(${say(d.openOn, today)}부터)`}.`
  const open = d.openOn <= today ? '지금' : `${say(d.openOn, today)}부터`
  if (!rule.byDays) return `${name} — ${ends}까지입니다. ${open} 다시 신청하실 수 있고, 그 전에 새로 받으셔야 끊기지 않습니다.`
  if (today > d.by) return `${name} — ${ends}까지입니다. 끊기지 않으려면 만료 ${rule.byDays}일 전(${say(d.by, today)})까지 신청하셨어야 합니다. 아직이시면 지금 바로 신청하셔야 합니다.`
  return `${name} — ${ends}까지입니다. 끊기지 않고 이어 가시려면 만료 ${rule.byDays}일 전인 ${say(d.by, today)}까지 다시 신청하셔야 합니다.`
}

export interface KeepLetter {
  ids: string[]
  /** 이어지려면 곧 신청해야 하거나 이미 끝난 것이 있다 · 때가 된 지 두 주가 지났다 — 같은 날 다른 안내가 있어도 띄운다 */
  urgent: boolean
  title: string
  lines: string[]
}

/** 안내할 만한 고객 — 계약 중이거나 일을 마친 고객(떠난 곳 · 보관한 곳 · 계약 전은 아니다) */
const isOurs = (r: ClientOpsRecord): boolean => r.archivedAt === null && contractStageOf(r.status) !== 'pre' && !leftAs(r)

/** 앞 단계 글을 보낸 지 이만큼은 지나야 다음 단계를 또 말한다 */
const REST_DAYS = 14

/** 지금 보낼 한 통 — 때가 된 것을 모두 한 글에 */
export function keepLetter(record: ClientOpsRecord, today: string): KeepLetter | null {
  if (!isOurs(record)) return null
  const now: { d: KeepDue; stage: KeepStage; id: string }[] = []
  const fresh: { d: KeepDue; id: string }[] = []
  for (const d of keepDues(record, today)) {
    const last = sentOn(record, d.id)
    if (d.done) {
      // 다시 신청하셨다고 한 것 — 끝나는 날이 지나면 새 증서를 부탁한다(받으면 끝나는 날이 새로 적혀 저절로 사라진다)
      const id = NOTICE(d.id, 'new')
      if (!KEEP_RULES[d.right.kind].yearly && today > addDays(d.ends, 2) && between(d.ends, today) <= LATE_DAYS && !record.notices?.[id]) fresh.push({ d, id })
      continue
    }
    const stage = keepStage(d, today)
    if (!stage || record.notices?.[NOTICE(d.id, stage)]) continue
    if (last && between(last, today) < REST_DAYS) continue
    now.push({ d, stage, id: NOTICE(d.id, stage) })
  }
  if (!now.length && !fresh.length) return null
  const certs = now.filter((x) => !KEEP_RULES[x.d.right.kind].yearly)
  const fees = now.filter((x) => KEEP_RULES[x.d.right.kind].yearly)
  const first = now[0] ?? fresh[0]
  const names = [...now, ...fresh].length
  const lines: string[] = []
  if (now.length) {
    lines.push(`가지고 계신 ${certs.length ? (fees.length ? '인증과 특허' : '인증') : '등록 권리'} 가운데 챙기실 때가 된 것이 있어 알려 드립니다.`, '', ...now.map((x) => `· ${keepLine(x.d, x.stage, today)}`))
    if (certs.some((x) => x.d.right.kind === 'venture' && x.stage !== 'late')) lines.push('', '벤처기업 확인으로 세금을 감면받고 계시면, 확인이 끊긴 채로 그 해가 끝나지 않게 하셔야 계속 받으실 수 있습니다.')
    if (certs.some((x) => x.stage !== 'late')) lines.push('', '이어 가실 생각이시면 답장 주세요. 준비하실 서류를 정리해서 보내 드리겠습니다.')
    if (fees.length) lines.push('', '특허사무소에 맡겨 두셨으면 냈는지만 확인해 보시면 됩니다. 이미 내셨으면 답장 주세요. 다음 해 몫을 챙기도록 적어 두겠습니다.')
  }
  if (fresh.length) lines.push(...(lines.length ? [''] : []), `${fresh.map((x) => x.d.right.name).join(' · ')} 새로 받으셨으면 한 장 보내 주세요. 다음에 끝나는 날을 적어 두고 미리 알려 드리겠습니다.`)
  const head = now.length
    ? KEEP_RULES[first.d.right.kind].yearly
      ? `${KEEP_RULES[first.d.right.kind].label} 연차료 ${md(first.d.ends)}까지`
      : `${first.d.right.name} ${md(first.d.ends)}까지`
    : `새 ${first.d.right.name} 부탁`
  return { ids: [...now, ...fresh].map((x) => x.id), urgent: now.some((x) => x.stage !== 'ready' || between(x.d.from, today) >= 14), title: `${head}${names > 1 ? ` 외 ${names - 1}건` : ''}`, lines }
}

/* ------------------------------------------------------------------ */
/* 신청하셨는지 · 내셨는지                                                    */
/* ------------------------------------------------------------------ */

export interface KeepAsk {
  id: string
  due: KeepDue
  title: string
  why: string
  yes: string
}

/** 알려 드린 지 두 주가 지났거나(마지막 날이 다가왔으면 닷새) 답을 모르는 것 — [아직] 이라고 하면 두 주 뒤 다시 묻는 것은 확인할 것(decisions)이 한다 */
export function keepAsks(record: ClientOpsRecord, today: string): KeepAsk[] {
  if (!isOurs(record)) return []
  return keepDues(record, today).flatMap((d) => {
    const told = sentOn(record, d.id)
    if (d.done || !told || between(told, today) < (between(today, d.by) <= 14 ? 5 : REST_DAYS)) return []
    const yearly = Boolean(KEEP_RULES[d.right.kind].yearly)
    const left = between(today, d.ends)
    const when =
      left < 0
        ? `${md(d.ends)}에 ${yearly ? '내는 날이 지났어요' : '끝났어요'}${d.graceOn && today <= d.graceOn ? ` — ${md(d.graceOn)}까지는 ${yearly ? '더 내고 낼' : '연장 신청할'} 수 있어요` : ''}`
        : `${md(d.ends)}까지 — ${left ? `${left}일 남음` : '오늘'}${d.by !== d.ends ? ` · ${today > d.by ? `신청할 날(${md(d.by)})이 지났어요` : `${md(d.by)}까지 신청해야 이어져요`}` : ''}`
    return [{ id: keepAskId(d.id), due: d, title: yearly ? `${d.right.name} — ${d.year}년차 연차료 내셨나요?` : `${d.right.name} — 다시 신청하셨나요?`, why: `${when} · ${md(told)}에 알려 드렸어요`, yes: yearly ? '네, 냈어요' : '네, 신청했어요' }]
  })
}

/** 신청했다 · 냈다고 적기 · 지우기 — 확인할 것의 [네] 와 같은 칸 */
export const withKeepDone = (record: ClientOpsRecord, dueId: string, now: string): ClientOpsRecord => ({ ...record, decided: { ...(record.decided ?? {}), [keepAskId(dueId)]: { a: 'yes', at: now } } })
export const withKeepUndone = (record: ClientOpsRecord, dueId: string): ClientOpsRecord => {
  const decided = { ...(record.decided ?? {}) }
  delete decided[keepAskId(dueId)]
  return { ...record, decided }
}

/* ------------------------------------------------------------------ */
/* 날짜 적기                                                             */
/* ------------------------------------------------------------------ */

/** 회사 정보 칸에 끝나는 날(연차료를 내는 것은 등록일)을 적는다 — 적혀 있던 번호 · 기관은 그대로 */
export function withKeepDate(record: ClientOpsRecord, right: KeepRight, date: string, makeId: () => string): ClientOpsRecord {
  if (!DAY.test(date)) return record
  const byReg = Boolean(KEEP_RULES[right.kind].yearly)
  const old = record.customFields.find((f) => f.label.trim() === right.field.trim())
  const no = right.id.slice(right.kind.length + 1)
  const base = (old?.value ?? (no ? `등록번호 ${no}` : '')).trim()
  const strip = (byReg ? [REG, REG_AFTER] : [UNTIL, UNTIL_WORD, UNTIL_RANGE]).reduce((t, re) => t.replace(new RegExp(re.source, 'g'), ''), NONE.test(base) || base === '있음' ? '' : base)
  const kept = strip.split('·').map((x) => x.replace(/^[\s:：()]+|[\s()]+$/g, '').trim()).filter(Boolean)
  const value = [...kept, byReg ? `등록일 ${date}` : `${date}까지`].join(' · ')
  const field: CustomProfileField = old ? { ...old, value } : { id: makeId(), group: 'credential', label: right.field, value }
  return { ...record, customFields: old ? record.customFields.map((f) => (f.id === old.id ? field : f)) : [...record.customFields, field] }
}

/* ------------------------------------------------------------------ */
/* 만나서 할 말 · 일정                                                      */
/* ------------------------------------------------------------------ */

/** 만나서 여쭐 말 — 곧 챙길 것 둘까지, 그리고 날짜를 모르는 것 하나 */
export function keepTalk(record: ClientOpsRecord, today: string): string[] {
  const near = keepDues(record, today)
    .filter((d) => !d.done && between(today, d.from) <= 60)
    .slice(0, 2)
    .map((d) => {
      const rule = KEEP_RULES[d.right.kind]
      if (rule.yearly) return d.ends < today ? `${d.right.name} ${d.year}년차 연차료는 내셨어요? ${say(d.graceOn, today)}이 지나면 권리가 없어져요.` : `${d.right.name} ${d.year}년차 연차료를 ${say(d.ends, today)} 전까지 내셔야 하는데, 특허사무소에서 챙겨 주고 있으세요?`
      if (d.ends < today) return `${josa(d.right.name, '이/가')} ${say(d.ends, today)}에 끝난 것으로 되어 있는데, 다시 받으셨어요?`
      return `${josa(d.right.name, '이/가')} ${say(d.ends, today)}까지예요. ${rule.byDays ? (today > d.by ? '다시 신청할 날이 이미 지나서 바로 신청하셔야 하는데, 준비하고 계세요?' : `${say(d.by, today)}까지는 다시 신청하셔야 이어지는데, 준비하고 계세요?`) : '그 전에 다시 받으셔야 하는데, 이어 가실 생각이세요?'}`
    })
  const blank = keepUnknown(record)[0]
  return [
    ...near,
    ...(blank
      ? [KEEP_RULES[blank.kind].yearly ? `${josa(blank.name, '은/는')} 언제 등록하셨어요? 등록증을 보여 주시면 해마다 내는 연차료를 챙겨 드릴게요.` : `${josa(blank.name, '은/는')} 언제까지예요? 끝나기 전에 미리 알려 드릴게요.`]
      : []),
  ]
}

export interface KeepDay {
  id: string
  on: string
  title: string
  detail: string
}

/** 일정 · 1년 일정표에 올릴 날 — 다시 신청할 마지막 날 · 연차료 내는 날(지난 것 · 답한 것은 뺀다) */
export function keepDays(record: ClientOpsRecord, today: string): KeepDay[] {
  if (!isOurs(record)) return []
  // 기업인증 화면에서 붙인 갱신 일정이 이미 있으면 · 서류함 칸의 '만료' 줄과 같은 날이면 한 번만
  const attached = (record.toolResults ?? []).filter((r) => r.toolKey === 'cert-os').flatMap((r) => r.deadlines.map((x) => x.title)).join(' ')
  const docEnds = new Set(allDocumentMetas(record).flatMap((m) => (record.documents?.[m.key]?.received && record.documents[m.key].validUntil && kindOf(m.label) ? [`${kindOf(m.label)}@${record.documents[m.key].validUntil}`] : [])))
  return keepDues(record, today)
    .filter((d) => !d.done && (isManyKind(d.right.kind) || !attached.includes(KEEP_RULES[d.right.kind].field)))
    .filter((d) => d.by !== d.ends || !docEnds.has(`${d.right.kind}@${d.ends}`))
    .flatMap((d) => {
      const rule = KEEP_RULES[d.right.kind]
      if (rule.yearly) return [{ id: d.id, on: d.ends, title: `${d.right.name} ${d.year}년차 연차료 내는 날`, detail: `지나도 ${md(d.graceOn)}까지는 더 내고 낼 수 있어요 · 그 뒤에는 권리가 없어져요` }]
      return [{ id: d.id, on: d.by >= today ? d.by : d.ends, title: d.by >= today && rule.byDays ? `${d.right.name} 다시 신청할 마지막 날` : `${d.right.name} 끝나는 날`, detail: rule.byDays && d.by >= today ? `${md(d.ends)}에 끝나요 — 만료 ${rule.byDays}일 전까지 신청해야 이어져요` : d.by < today && rule.byDays ? '신청할 날이 지났어요 — 바로 신청해야 해요' : '끝나기 전에 다시 받아야 이어져요' }]
    })
    .filter((x) => x.on >= today)
}
