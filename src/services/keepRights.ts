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
import { CUSTOM_FACT_PREFIX, usableFactValue } from './customerFacts'
import { OLD_NOTE, SHARED, keepDates, fragsOf, readEnd, readReg, rightNumbers, rightTexts, tidyNumbers, withEndDay, withFiledDay, withRegDay, withRightEnd } from './keepRead'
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
  /** 유효기간(년) — 확인서 · 인증서(증서에 적힌 날이 먼저다) */
  valid?: number
  law: string
  url: string
}

const biz = (r: RenewalRule): Pick<KeepRule, 'openDays' | 'byDays' | 'graceDays'> => ({ openDays: r.openDays, byDays: r.byDays ?? 0, ...(r.graceDaysAfter ? { graceDays: r.graceDaysAfter } : {}) })
const LAW = 'https://www.law.go.kr'
const ISO_KEEP = { ahead: 120, valid: 3, byDays: 0, law: '인증기관 갱신심사 일정(3년)', url: '' }
const YEARLY = { ahead: 60, byDays: 0, graceMonths: 6, url: `${LAW}/법령/특허료등의징수규칙` }

/** 새 벤처 확인 기준(2027-02-21 시행) — 그 전이어도 두 기준 모두에 맞는 140일 전을 말한다 */
const VENTURE = RENEWAL_RULES.venture!.dated!.find((x) => x.from)!

export const KEEP_RULES: Record<KeepKind, KeepRule> = {
  venture: { label: '벤처기업확인서', valid: 3, re: /^벤처(?!\s*(?:투자|캐피탈))/, field: '벤처기업', ahead: VENTURE.noticeDays, openMonths: 6, byDays: VENTURE.byDays ?? 140, law: '벤처기업확인요령 제19조(고시 제2026-68호)', url: `${LAW}/LSW/admRulLsInfoP.do?admRulSeq=2100000284090` },
  innobiz: { label: '이노비즈 확인서', valid: 3, re: /이노\s*비즈|inno-?\s*biz|기술\s*혁신형/i, field: '이노비즈', ahead: 110, ...biz(RENEWAL_RULES.innobiz!.rule), law: '기술혁신형 중소기업 운영규정 제15조', url: 'https://www.innobiz.net/' },
  mainbiz: { label: '메인비즈 확인서', valid: 3, re: /메인\s*비즈|main-?\s*biz|경영\s*혁신형/i, field: '메인비즈', ahead: 110, ...biz(RENEWAL_RULES.mainbiz!.rule), law: '경영혁신형 중소기업 운영규정 제15조', url: 'https://www.smes.go.kr/mainbiz/' },
  women: { label: '여성기업 확인서', valid: 3, re: /^여성\s*기업/, field: '여성기업', ahead: 45, openMonths: 1, byDays: 0, law: '여성기업 확인요령 제8조', url: `${LAW}/LSW/admRulLsInfoP.do?admRulSeq=2100000255274` },
  direct: { label: '직접생산확인증명서', valid: 2, re: /^직접\s*생산/, field: '직접생산확인', ahead: 45, openDays: 30, byDays: 0, law: '판로지원법 시행규칙 제5조 · 공공구매종합정보망 안내', url: 'https://www.smpp.go.kr/' },
  iso9001: { label: 'ISO 9001 인증서', re: /ISO\s*9001/i, field: 'ISO 9001', ...ISO_KEEP },
  iso14001: { label: 'ISO 14001 인증서', re: /ISO\s*14001/i, field: 'ISO 14001', ...ISO_KEEP },
  iso45001: { label: 'ISO 45001 인증서', re: /ISO\s*45001/i, field: 'ISO 45001', ...ISO_KEEP },
  patent: { label: '특허', re: /^특허(?!\s*(?:출원|법인|사무소|우선|전략))/, field: '특허', yearly: { term: 20 }, ...YEARLY, law: '특허법 제79조 · 제81조 · 특허료 등의 징수규칙 제8조' },
  utility: { label: '실용신안', re: /^실용\s*신안/, field: '실용신안', yearly: { term: 10 }, ...YEARLY, law: '실용신안법 제22조 · 특허료 등의 징수규칙 제8조' },
  design: { label: '디자인', re: /^디자인(?:\s*(?:등록|권)|\s*\d|$)/, field: '디자인', yearly: { term: 20 }, ...YEARLY, law: '디자인보호법 제91조 · 특허료 등의 징수규칙 제8조' },
  trademark: { label: '상표', re: /^상표/, field: '상표', years: 10, ahead: 180, openMonths: 12, byDays: 0, graceMonths: 6, law: '상표법 제83조 · 제84조', url: `${LAW}/법령/상표법` },
}
const KINDS = Object.keys(KEEP_RULES) as KeepKind[]

/** 기준만 한 줄로 — AI 에 묻는 말에 같이 보내는 글(D-1114 `ruleFacts`). 숫자는 위 표에서 읽는다 */
export function keepRuleText(k: KeepKind): string {
  const r = KEEP_RULES[k]
  if (r.yearly)
    return `권리는 출원일부터 ${r.yearly.term}년까지. 처음 3년 몫은 등록할 때 내고 4년차 몫부터 해마다 등록일에 해당하는 날 전까지 냅니다. 놓치면 그 뒤 ${r.graceMonths}개월까지는 더 내고 낼 수 있고, 그것도 지나면 권리가 사라집니다(금액은 특허청 수수료표에서 확인)`
  if (r.years) return `등록일부터 ${r.years}년 · 끝나기 ${r.openMonths}개월 전부터 갱신 신청 · 놓치면 끝난 뒤 ${r.graceMonths}개월까지는 더 내고 신청할 수 있음 · ${r.years}년씩 이어 갈 수 있음`
  const term = r.valid ? `유효기간 ${r.valid}년 · ` : ''
  if (k === 'venture') return `${term}끝나기 ${r.byDays}일 전까지 다시 신청하고 끝나기 전에 확인을 받아야 이어짐(2027-02-21 시행 · ${r.openMonths}개월 전부터 안내). 2027-02-20까지는 끝나기 2개월 전부터 끝난 뒤 1개월까지 신청할 수 있지만 확인기관은 끝나기 전에 승인을 끝내라고 안내 — 두 기준 모두에 맞는 날은 끝나기 ${r.byDays}일 전`
  const open = r.openMonths ? `끝나기 ${r.openMonths}개월 전부터` : r.openDays ? `끝나기 ${r.openDays}일 전부터` : ''
  const by = r.byDays ? `끊기지 않으려면 끝나기 ${r.byDays}일 전까지 신청` : '끝나는 날까지 마쳐야 끊기지 않음'
  const late = r.graceDays ? `끝난 뒤 ${r.graceDays}일까지도 신청은 되지만 그 사이 비는 날이 생길 수 있음` : ''
  return term + [open ? `${open} 다시 신청할 수 있음` : `${r.law} — 인증기관과 심사 날짜를 먼저 잡기`, by, late].filter(Boolean).join(' · ')
}

/* ------------------------------------------------------------------ */
/* 날짜                                                                  */
/* ------------------------------------------------------------------ */

const DAY = /^\d{4}-\d{2}-\d{2}$/
const addDays = (ymd: string, n: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
/** n 달 뒤(앞) 같은 날 — 그 달에 그 날이 없으면 말일 */
const addMonths = (ymd: string, n: number): string => {
  const [y, m, d] = ymd.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
const between = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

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
  /** 날짜가 적혀 있는데 무슨 날인지 또렷하지 않다 — 적힌 글 그대로(고객 글에는 쓰지 않고 여쭌다) */
  ask?: string
}

/** 이름 뒤에 붙어도 그 인증 · 권리를 가리키는 말 — 이것 말고 다른 글이 남으면('이노비즈 점수 · 특허 비용') 가진 것의 이름이 아니다 */
const SUFFIX = /기업|중소기업|확인|인증|등록|증명|유효|기간|번호|여부|만료|보유|현황|건수|건|서|증|권|원부|일|갱신본|최신|사본|원본|품질|환경|안전보건|경영|시스템|20\d\d|\d+|[\s()·:：/,.-]/g
/** 이름(칸 · 서류)이 가리키는 것들 — 'ISO 9001/14001' 은 둘 */
function kindsOf(name: string): { kinds: KeepKind[]; /** 이름에 모르는 글이 더 있다(특허 제목일 수 있다) */ more: boolean } {
  const t = noOffice(name).trim()
  const kinds = KINDS.filter((k) => KEEP_RULES[k].re.test(t) || (k.startsWith('iso') && /ISO/i.test(t) && t.includes(k.slice(3))))
  if (!kinds.length) return { kinds, more: false }
  const left = kinds.reduce((x, k) => x.replace(new RegExp(KEEP_RULES[k].re.source.replace('^', ''), 'gi'), ''), t.replace(/ISO/gi, '')).replace(/실용\s*신안|상표|특허|디자인/g, '').replace(SUFFIX, '')
  return { kinds, more: left !== '' }
}
const isManyKind = (k: KeepKind): boolean => Boolean(KEEP_RULES[k].yearly) || k === 'trademark'
const BY_NUMBER: Record<string, KeepKind> = { 10: 'patent', 20: 'utility', 30: 'design', 40: 'trademark', 41: 'trademark', 45: 'trademark' }
const docName = (label: string): string => label.replace(/\s*\(\d+\)$/, '')
/** 서류 칸 이름이 여기서 챙기는 인증 · 확인서인가 */
export const isKeepDoc = (label: string): boolean => {
  const { kinds, more } = kindsOf(docName(label))
  return kinds.length > 0 && !more
}
/** 화면 한 줄 — 다음에 할 일(창 · 말이 같은 글) */
export function keepWhen(d: KeepDue, today: string): string {
  const say = (x: string): string => `${x.slice(0, 4) === today.slice(0, 4) ? '' : `${x.slice(0, 4)}년 `}${Number(x.slice(5, 7))}월 ${Number(x.slice(8, 10))}일`
  if (d.half) return `${say(d.ends)}까지 — 등록료를 나눠 내셨으면 두 번째 몫`
  if (d.doubt) return `${say(d.ends)} 전까지 ${d.year}년차 연차료 · ${d.doubt}년차분을 내셨는지 확인이 필요해요`
  if (d.year) return d.ends < today ? `${d.year}년차 연차료 · ${say(d.graceOn)}까지는 더 내고 낼 수 있어요` : `${say(d.ends)} 전까지 ${d.year}년차 연차료`
  if (d.done) return `${say(d.ends)}까지 · 다시 신청하셨어요`
  if (d.ends < today) return `${say(d.ends)}에 끝났어요${d.graceOn && today <= d.graceOn ? ` · ${say(d.graceOn)}까지는 다시 신청할 수 있어요` : ''}`
  if (d.by === d.ends) return `${say(d.ends)}까지`
  return today > d.by ? `${say(d.ends)}까지 · 신청할 날이 지났어요` : `${say(d.by)}까지 다시 신청해야 이어져요`
}
const ymdSay = (d: string): string => `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

const NAMES = KINDS.map((k) => ({ k, re: new RegExp(KEEP_RULES[k].re.source.replace('^', ''), 'gi') }))
/** 기관 이름('중소벤처기업부 장관 · 서울지방중소벤처기업청장')은 인증 이름이 아니다 */
const noOffice = (t: string): string => t.replace(/(?:[가-힣]{2,4}지방\s*)?중소\s*벤처\s*기업\s*(?:부|청|진흥\s*공단)?\s*(?:장관|장)?|벤처\s*기업\s*협회/g, ' ')
const isoWord = (raw: string): string => {
  const t = noOffice(raw)
  return t.replace(/(ISO\s*)?(9001|14001|45001)(?!\d)/gi, (m: string, _iso: string, no: string, at: number) => (/\d/.test(t[at - 1] ?? '') ? m : `ISO ${no}`))
}
/** 이 조각이 이름을 부르는 것 — '이노비즈 준비 중' */
const namedIn = (words: string): KeepKind[] => {
  const t = isoWord(words)
  return NAMES.filter(({ re }) => t.search(re) >= 0).map(({ k }) => k)
}
/** 인증 · 권리 이름을 지운 글 — 남은 것이 아는 말뿐인지 본다 */
const withoutNames = (words: string): string => NAMES.reduce((x, { re }) => x.replace(re, ' '), isoWord(words)).replace(/ISO|실용\s*신안|특허|상표|디자인/gi, ' ')

/** 한 칸에 여러 인증을 적은 글 — 이름이 바뀌는 데서 나눈다. 이름이 없는 조각은 앞 이름의 것(맨 앞은 칸 이름의 것) */
function groupsOf(text: string, first: readonly KeepKind[]): { kinds: readonly KeepKind[]; text: string }[] {
  const out: { kinds: readonly KeepKind[]; from: number; to: number }[] = first.length ? [{ kinds: first, from: 0, to: 0 }] : []
  for (const f of fragsOf(text)) {
    const named = namedIn(f.words)
    const cur = out[out.length - 1]
    if (named.length && (!cur || !named.every((k) => cur.kinds.includes(k)) || (!first.length && cur.to > cur.from))) out.push({ kinds: named, from: f.from, to: f.to })
    else if (cur) cur.to = f.to
  }
  const all = out.filter((g) => g.to > g.from).map((g) => ({ ...g, text: text.slice(g.from, g.to) }))
  // '9001, 14001 (둘 다 2028.6.15까지)' — 날짜가 없는 앞 것들도 같은 날
  const last = all[all.length - 1]
  if (all.length > 1 && SHARED.test(last.text) && keepDates(last.text).length && all.slice(0, -1).every((g) => !keepDates(g.text).length)) return [{ kinds: [...new Set(all.flatMap((g) => g.kinds))], text: text.slice(all[0].from, last.to) }]
  return all.map((g) => ({ kinds: g.kinds, text: g.text }))
}

/** 여러 인증 · 권리를 한 칸에 적는 칸 이름 */
const LIST_FIELD = /^(?:보유\s*)?(?:인증서?|지식\s*재산권?|산업\s*재산권?|지재권)\s*(?:보유)?\s*(?:현황|내역|목록)?$/

type Found = KeepRight & { /** 이 권리만 적힌 칸(3) · 여러 건이 적힌 칸(2) · 보유 인증 글(1) */ rank: number }
const known = (r: KeepRight): boolean => !r.ask && Boolean(r.until || r.regOn)

/** 업체 기록에서 읽은 인증 · 확인서 · 산업재산권 — 같은 것은 가장 늦게 끝나는 것 하나 */
export function keepRights(record: ClientOpsRecord, today = ''): KeepRight[] {
  const out = new Map<string, Found>()
  const put = (r: Found): void => {
    const cur = out.get(r.id)
    if (!cur) return void out.set(r.id, r)
    // 번호를 모르는 서로 다른 칸의 권리가 같은 날 등록됐으면 둘이다
    if (isManyKind(r.kind) && !numberOf(r) && r.regOn && r.rank === 3 && cur.rank === 3 && r.field !== cur.field) return put({ ...r, id: `${r.id}-${[...out.keys()].filter((k) => k.startsWith(r.id)).length + 1}` })
    // 날짜를 아는 쪽 → 그 권리만 적힌 칸(번호 있는 것) → 더 늦게 끝나는 쪽
    const wins = known(r) !== known(cur) ? known(r) : known(r) ? (isManyKind(r.kind) && r.rank !== cur.rank ? r.rank > cur.rank : r.until > cur.until) : Boolean(r.ask) && !cur.ask
    if (wins) out.set(r.id, { ...r, field: r.field || cur.field })
  }
  const make = (kind: KeepKind, no: string, field: string, rank: number, x: { until: string; regOn?: string; filedOn?: string; paidTo?: string; ask?: string }): Found => {
    const rule = KEEP_RULES[kind]
    const regOn = x.regOn ?? ''
    const until = rule.yearly ? '' : x.until || (rule.years && regOn ? addMonths(regOn, rule.years * 12) : '')
    // 번호를 모르는 것이 여럿일 수 있다 — 등록한 날로 가른다
    const id = no ? `${kind}-${no}` : isManyKind(kind) && (regOn || until) ? `${kind}-${regOn || until}` : kind
    return { id, kind, name: no ? `${rule.label} 제${no}호` : rule.label, field, until, regOn, filedOn: x.filedOn ?? '', paidTo: rule.yearly ? (x.paidTo ?? '') : '', ...(x.ask ? { ask: x.ask } : {}), rank }
  }
  const read = (kinds: readonly KeepKind[], text: string, field: string, rank: number, labelNo = '', strict = false, bare = false): Found[] =>
    kinds.flatMap((kind): Found[] => {
      if (!isManyKind(kind)) {
        const e = readEnd(text, withoutNames, bare, today)
        return e.held ? [make(kind, '', field, rank, { until: e.until, ...(e.ask ? { ask: text.trim() } : {}) })] : []
      }
      if (kind !== kinds.find(isManyKind)) return []
      const texts = rightTexts(text)
      return texts.flatMap((t): Found[] => {
        const no = t.no || (texts.length === 1 ? labelNo : '')
        const e = readReg(t.text, no !== '', withoutNames, bare, today, (no ? BY_NUMBER[no.slice(0, 2)] : kind) === 'trademark')
        // 번호 · 등록한 날이 없으면 가지고 있다고 적은 글이어야 하고, 칸 이름에 다른 말이 섞이지 않아야 한다('특허 담당자' · '특허 비용')
        if (!e.held || (strict && !no && !e.reg && !e.until)) return []
        return [make(no ? BY_NUMBER[no.slice(0, 2)] : kind, no, field, texts.length > 1 ? Math.min(rank, 2) : rank, { until: e.until, regOn: e.reg, filedOn: e.filed, paidTo: e.paid, ...(e.ask ? { ask: t.text.trim() } : {}) })]
      })
    })
  const fromField = (label: string, raw: string): void => {
    // 여러 가지를 한 칸에 적는 이름 — 'ISO' · '보유 인증' · '지식재산권'
    const list = LIST_FIELD.test(label)
    const many = list || (/^ISO/i.test(label) && !/\d{4,5}/.test(label))
    const { kinds, more } = many ? { kinds: [] as KeepKind[], more: false } : kindsOf(label)
    if (!kinds.length && !many) return
    // 칸 이름이 무슨 날인지 말하면('이노비즈 만료일 : 2027-06-30') 적힌 글 앞에 붙여 읽는다
    const named = /(만료일?|유효\s*기간|유효\s*기한|등록일)\s*$/.exec(label)?.[1]
    const value = tidyNumbers(named && /^[^가-힣A-Za-z~]*$/.test(raw.trim()) ? `${named} ${raw.trim()}` : raw)
    const labelNo = rightNumbers(tidyNumbers(label))[0]?.no ?? ''
    const own = kinds.length === 1 ? 3 : 2
    groupsOf(value, list && !namedIn(value).length && rightNumbers(value).length ? ['patent'] : kinds).forEach((g, i) => {
      const mine = i === 0 && !many
      // 이름에 모르는 말이 섞인 칸('이노비즈 점수 · 벤처 담당자')은 그 인증의 칸이 아니다 — 특허는 제목일 수 있어 번호 · 등록일이 있으면 읽는다
      if (mine && more && !isManyKind(kinds[0])) return
      for (const r of read(g.kinds, g.text, mine ? label : '', mine ? own : 2, mine ? labelNo : '', mine && more, many)) put(r)
    })
  }
  const seen = new Set<string>()
  for (const f of record.customFields ?? []) {
    if (!f.label.trim() || !f.value.trim()) continue
    seen.add(f.label.trim())
    fromField(f.label.trim(), f.value)
  }
  for (const [k, v] of Object.entries(record.factValues ?? {})) {
    const label = k.startsWith(CUSTOM_FACT_PREFIX) ? k.slice(CUSTOM_FACT_PREFIX.length).trim() : ''
    if (label && !seen.has(label) && String(v).trim()) fromField(label, String(v))
  }
  for (const m of allDocumentMetas(record)) {
    const st = record.documents?.[m.key]
    // 서류에 찍힌 유효기간만 — 발급일에서 어림한 날은 쓰지 않는다
    if (!st?.received || typeof st.validUntil !== 'string' || !DAY.test(st.validUntil) || !isKeepDoc(m.label)) continue
    for (const kind of kindsOf(docName(m.label)).kinds) {
      if (KEEP_RULES[kind].yearly) continue
      // 회사 정보 칸에 같은 날로 이미 적혀 있으면(등록증을 올리면 칸도 채워진다) 한 번만
      if (isManyKind(kind) && [...out.values()].some((r) => r.kind === kind && r.until === st.validUntil)) continue
      put(make(kind, '', '', 3, { until: st.validUntil }))
    }
  }
  for (const text of [usableFactValue(record, 'certifications'), usableFactValue(record, 'patents')]) {
    for (const g of groupsOf(tidyNumbers(text), rightNumbers(tidyNumbers(text)).length && !namedIn(text).length ? ['patent'] : []))
      for (const r of read(g.kinds, g.text, '', 1, '', false, true)) {
        const same = [...out.values()].filter((x) => x.kind === r.kind)
        // 번호 있는 특허 칸이 이미 있으면 '특허 2건' 같은 글을 하나 더 세지 않는다 · 인증은 칸에서 날짜를 알면 그것으로
        if (isManyKind(r.kind) ? !(r.id === r.kind && same.length) && !(out.has(r.id) && known(out.get(r.id)!)) : !same.some(known)) put(r)
      }
  }
  const all = [...out.values()]
  // 번호를 모르는 같은 권리가 둘 이상이면 등록한 날로 부른다
  const noName = (r: KeepRight): boolean => r.name === KEEP_RULES[r.kind].label
  return all.map(({ rank: _rank, ...r }) => ({
    ...r,
    name: isManyKind(r.kind) && noName(r) && (r.regOn || r.until) && all.filter((x) => x.kind === r.kind && noName(x)).length > 1 ? `${r.name}(${r.regOn ? `${ymdSay(r.regOn)} 등록` : `${ymdSay(r.until)}까지`})` : r.name,
    field: r.field || (numberOf(r) ? `${KEEP_RULES[r.kind].field} ${numberOf(r)}` : KEEP_RULES[r.kind].field),
  }))
}
/** 등록번호 — 모르면 '' */
const numberOf = (r: Pick<KeepRight, 'id' | 'kind'>): string => /^\d{2}-\d{7}$/.exec(r.id.slice(r.kind.length + 1))?.[0] ?? ''

/** 챙기지 못하는 까닭 — day 날짜를 모름 · text 적힌 날이 무슨 날인지 모름 · filed 출원한 날을 알아야 언제까지 내는지 안다 · old 예전 기준의 디자인 · renewed 갱신했는지 모르는 상표 */
export type KeepWhy = 'day' | 'text' | 'filed' | 'old' | 'renewed'
/** 이 권리에서 여쭤야 할 것 — 챙길 수 있으면 null. '챙길 것이 없어요' 라고 하기 전에 본다 */
export function keepWhy(r: KeepRight, today: string): KeepWhy | null {
  const rule = KEEP_RULES[r.kind]
  if (r.ask) return 'text'
  if (rule.yearly) {
    if (!r.regOn) return 'day'
    if (addMonths(r.regOn, rule.yearly.term * 12) <= today) return null
    if (oldDesign(r)) return 'old'
    if (r.filedOn) return null
    const next = nextYearly(r.regOn, today)
    return next >= addMonths(r.regOn, (rule.yearly.term - FILED_GAP) * 12) ? 'filed' : null
  }
  if (!r.until) return 'day'
  return r.kind === 'trademark' && r.regOn && r.until === addMonths(r.regOn, 120) && addMonths(r.until, 6) < today ? 'renewed' : null
}
/** 디자인권 존속기간(출원일부터 20년)은 2014-07-01 뒤에 출원한 것부터 — 그 전 것은 남은 기간을 세지 않고 확인하게 한다 */
const oldDesign = (r: KeepRight): boolean => r.kind === 'design' && (r.filedOn || r.regOn) < (r.filedOn ? DESIGN_NEW_FROM : addMonths(DESIGN_NEW_FROM, 18))
/** 오늘 뒤로 처음 오는 연차료 내는 날 */
const nextYearly = (regOn: string, today: string): string => {
  let n = 3
  while (n < 25 && addMonths(regOn, n * 12) < today) n += 1
  return addMonths(regOn, n * 12)
}

/** 날짜를 몰라 챙기지 못하는 것 — 여쭤볼 것 */
export const keepUnknown = (record: ClientOpsRecord, today: string): (KeepRight & { why: KeepWhy })[] =>
  keepRights(record, today).flatMap((r) => {
    const why = keepWhy(r, today)
    return why ? [{ ...r, why }] : []
  })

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
  /** 상표 등록료를 5년씩 나눠 냈을 때의 두 번째 몫 */
  half?: boolean
  /** 벤처 — 2027-02-20 까지의 기준으로 신청할 수 있는 것 */
  oldRule?: boolean
  /** 지난번 몫(n 년차분)을 냈는지 모르는 채 여섯 달이 지났다 — 권리가 그대로인지부터 */
  doubt?: number
  /** 신청했다 · 냈다고 답했다 */
  done: boolean
}

type Kept = Pick<ClientOpsRecord, 'notices' | 'decided'>
/** 신청했는지 · 냈는지 답의 열쇠 */
export const keepAskId = (dueId: string): string => `ask:${dueId}`
const NOTICE = (id: string, stage: KeepStage | 'new'): string => (stage === 'ready' ? id : `${id}#${stage}`)
const KEY = /^(?:ask:)?(keep:[^@\s]+)@(\d{4}-\d{2}-\d{2})(?:#(last|late|new))?$/
/** 적어 둔 날을 며칠 고쳐도 같은 것으로 본다 — 다 보낸 안내 · 받은 답이 풀려 또 나가지 않게 */
const SAME_DAYS = 40
const sameDue = (key: string, id: string): string | null => {
  const k = KEY.exec(key)
  const d = KEY.exec(id)
  return k && d && k[1] === d[1] && Math.abs(between(k[2], d[2])) <= SAME_DAYS ? (k[3] ?? 'ready') : null
}
/** 이 건에 보낸 단계마다 보낸 날 */
const sentStages = (r: Kept, id: string): Map<string, string> => {
  const out = new Map<string, string>()
  for (const [k, v] of Object.entries(r.notices ?? {})) {
    const stage = sameDue(k, id)
    if (stage && v > (out.get(stage) ?? '')) out.set(stage, v)
  }
  return out
}
const sentOn = (r: Kept, id: string): string => [...sentStages(r, id).values()].sort().pop() ?? ''
const answered = (r: Kept, id: string): { a: string; at: string } | undefined => {
  let best: { a: string; at: string } | undefined
  for (const [k, v] of Object.entries(r.decided ?? {})) if (k.startsWith('ask:keep:') && sameDue(k, id) && (!best || v.at > best.at)) best = v
  return best
}
/** 끝난 지 이만큼 지나면 여기서는 그만 말한다(지난해 것이 계속 뜨지 않게) */
const LATE_DAYS = 45
/** 돈을 내는 것인가(연차료 · 나눠 내는 상표 등록료) — 신청하는 것과 묻는 말이 다르다 */
const isFee = (d: KeepDue): boolean => Boolean(d.year || d.half)

/** 새 벤처 확인 기준이 시행되기 전 마지막 날 — 이날까지는 만료 2개월 전부터 만료 후 1개월까지 신청하면 이어진다 */
const VENTURE_OLD_UNTIL = '2027-02-20'
const DESIGN_NEW_FROM = '2014-07-01'
/** 출원일을 모를 때 — 등록까지 걸린 만큼 먼저 끝난다. 끝나기 전 이만큼은 출원한 날부터 여쭌다 */
const FILED_GAP = 4

/** 권리 하나에서 지금 챙길 날 */
function duesOf(record: ClientOpsRecord, r: KeepRight, today: string): KeepDue[] {
  // 또렷하지 않은 것은 고객 글 · 일정에 쓰지 않는다(창 · 미팅 준비에서 여쭌다)
  if (keepWhy(r, today)) return []
  const rule = KEEP_RULES[r.kind]
  const key = r.id
  const make = (ends: string, more: Partial<KeepDue> = {}): KeepDue => {
    const id = `keep:${key}@${ends}`
    return {
      right: r,
      id,
      ends,
      openOn: rule.openMonths ? addMonths(ends, -rule.openMonths) : rule.openDays ? addDays(ends, -rule.openDays) : '',
      by: addDays(ends, -rule.byDays),
      graceOn: rule.graceMonths ? addMonths(ends, rule.graceMonths) : rule.graceDays ? addDays(ends, rule.graceDays) : '',
      from: addDays(ends, -rule.ahead),
      done: answered(record, id)?.a === 'yes',
      ...more,
    }
  }
  if (!rule.yearly) {
    if (!r.until) return []
    if (r.kind === 'venture' && today <= VENTURE_OLD_UNTIL && addMonths(r.until, -2) <= addDays(VENTURE_OLD_UNTIL, -10)) {
      // 지금 기준으로 신청할 수 있는 것 — 새 기준(140일 전)으로 '이미 늦었다' 고 하지 않는다
      const openOn = addMonths(r.until, -2)
      const min = (a: string, b: string): string => (a < b ? a : b)
      return [make(r.until, { openOn, by: min(r.until, VENTURE_OLD_UNTIL), graceOn: min(addDays(r.until, 30), VENTURE_OLD_UNTIL), from: addDays(openOn, -14), oldRule: true })]
    }
    const out = [make(r.until)]
    if (r.kind === 'trademark') {
      // 등록료를 5년씩 나눠 냈으면 두 번째 몫(상표법 제72조 · 제83조③) — 나눠 냈는지는 모르므로 그렇게 말한다
      const half = addMonths(r.until, -60)
      if (half >= today || (sentOn(record, `keep:${key}@${half}`) && between(half, today) <= LATE_DAYS)) out.unshift(make(half, { half: true, openOn: '', by: half, graceOn: '', from: addDays(half, -60) }))
    }
    return out
  }
  // 처음 세 해 몫은 등록할 때 낸다 — 4년차분부터 등록한 날에 맞춰 해마다
  const stop = addMonths(r.filedOn || r.regOn, rule.yearly.term * 12)
  let doubt = 0
  for (let n = 3; n < 20; n += 1) {
    const ends = addMonths(r.regOn, n * 12)
    if (ends >= stop) return []
    if (r.paidTo && ends <= r.paidTo) continue
    const d = make(ends, { year: n + 1 })
    if (d.done) {
      doubt = 0
      continue
    }
    // 지난 몫은 우리가 미리 알려 드린 것만(특허사무소에서 내고 있을 수 있다)
    if (ends < today) {
      const told = sentOn(record, d.id)
      if (told && today <= d.graceOn) return [d]
      if (told) doubt = n + 1
      continue
    }
    return [doubt ? { ...d, doubt } : d]
  }
  return []
}

/** 가지고 계신 것마다 다음에 챙길 날 — 이른 차례. 날짜를 모르는 것 · 끝난 지 오래된 것은 뺀다 */
export function keepDues(record: ClientOpsRecord, today: string): KeepDue[] {
  const seen = new Set<string>()
  return keepRights(record, today)
    .flatMap((r) => duesOf(record, r, today))
    .filter((d) => d.ends >= addDays(today, -LATE_DAYS) || (d.graceOn !== '' && d.graceOn >= today))
    .filter((d) => !seen.has(d.id) && seen.add(d.id))
    .sort((a, b) => (a.done === b.done ? a.by.localeCompare(b.by) || a.id.localeCompare(b.id) : a.done ? 1 : -1))
}

/** 마지막으로 알리는 때 — 신청할 마지막 날 이만큼 전 */
const LAST_DAYS = 14
/** 지금 어느 때인가 — 아직 이르면 null */
export function keepStage(d: KeepDue, today: string): KeepStage | null {
  if (today > d.ends) return 'late'
  if (today >= addDays(d.by, -LAST_DAYS)) return 'last'
  return today >= d.from ? 'ready' : null
}

/** 이 서류의 만료를 여기서 챙기고 있나 — 챙기는 것만 '서류 새로 받기' 물음에서 뺀다 */
export function keepCoversDoc(record: ClientOpsRecord, label: string, endsOn: string, today: string): boolean {
  if (!isOurs(record) || !isKeepDoc(label)) return false
  const { kinds } = kindsOf(docName(label))
  return keepDues(record, today).some((d) => kinds.includes(d.right.kind) && d.ends === endsOn)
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
  if (d.half)
    return stage === 'late'
      ? `${name} — 등록료를 5년씩 나눠 내기로 하셨으면 두 번째 5년 치를 ${say(d.ends, today)}까지 내셨어야 합니다. 내셨는지 특허사무소에 확인 부탁드립니다.`
      : `${name} — 등록료를 5년씩 나눠 내기로 하셨으면 두 번째 5년 치를 ${say(d.ends, today)}까지 내셔야 상표가 이어집니다. 처음에 10년 치를 한 번에 내셨으면 하실 일이 없습니다.`
  if (d.year) {
    const what = `다음 1년 치 연차료(${d.year}년차분)`
    if (stage === 'late') return `${name} — ${what}는 ${say(d.ends, today)}까지였습니다. 내셨는지 확인 부탁드립니다. 아직이시면 ${say(d.graceOn, today)}까지는 조금 더 내고 낼 수 있지만, 그 뒤에는 권리가 없어집니다.`
    return `${name} — ${what}를 ${say(d.ends, today)} 전까지 내셔야 합니다.${d.doubt ? ` 지난번에 알려 드린 ${d.doubt}년차분을 내셨는지 확인하지 못했습니다. 안 내셨으면 권리가 없어졌을 수 있으니 특허사무소에 먼저 확인해 보시기 바랍니다.` : ''}`
  }
  const ends = say(d.ends, today)
  const back = `${say(d.graceOn || d.ends, today)}까지는 ${kind === 'trademark' ? '갱신을 신청하실' : '다시 신청하실'} 수 있습니다.`
  if (stage === 'late') {
    return `${name} — ${ends}에 끝난 것으로 적혀 있습니다. 이미 다시 받으셨으면 새 ${kind === 'trademark' ? '등록증' : '증서'}를 보내 주세요. ${d.graceOn && today <= d.graceOn ? `아직이시면 ${back}` : '아직이시면 처음 받을 때처럼 새로 신청하셔야 합니다.'}`
  }
  if (d.oldRule)
    return `${name} — ${ends}까지입니다. 이어 가시려면 ${d.openOn <= today ? '' : `${say(d.openOn, today)}부터 `}${say(d.by, today)}까지 다시 신청하셔야 합니다. 2월 21일부터는 만료 140일 전까지 신청하도록 기준이 바뀌니, 그 전에 확인기관에 날짜를 확인하고 신청하시는 편이 안전합니다.`
  if (kind.startsWith('iso')) return `${name} — ${ends}까지입니다. 갱신심사를 그 전에 마치셔야 하니 인증기관과 심사 날짜를 먼저 잡으셔야 합니다.`
  if (kind === 'trademark') return `${name} — ${ends}까지입니다. 갱신을 신청하시면 10년 더 이어집니다${d.openOn <= today ? '(지금 신청하실 수 있습니다)' : `(${say(d.openOn, today)}부터)`}.`
  const open = d.openOn <= today ? '지금' : `${say(d.openOn, today)}부터`
  if (!rule.byDays) return `${name} — ${ends}까지입니다. ${open} 다시 신청하실 수 있고, 그 전에 새로 받으셔야 끊기지 않습니다.`
  // 새 기준이 시행되기 전 날을 '했어야 한다' 고 탓하지 않는다
  if (today > d.by && kind === 'venture' && d.by <= VENTURE_OLD_UNTIL) return `${name} — ${ends}까지입니다. 심사가 끝나기 전에 만료되면 끊기니 지금 바로 확인기관에 날짜를 확인하고 신청하셔야 합니다.`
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

/** 이 일로 한 분께 글을 보낸 지 이만큼은 지나야 또 보낸다(권리마다가 아니라 고객마다) */
const REST_DAYS = 14
/** 신청할 마지막 날이 코앞이면 이만큼만 쉰다 */
const REST_SOON = 7
/** 한 통을 보낼 때 곧 때가 되는 것도 같이 — 며칠 사이로 또 보내지 않게 */
const GATHER_DAYS = 45
/** 연차료는 내는 날이 지나도 여섯 달이 있다 — 그 일만으로 따로 보내는 것은 이만큼 뒤 */
const FEE_LATE_AFTER = 30

/** 지금 보낼 한 통 — 때가 된 것을 모두 한 글에 */
export function keepLetter(record: ClientOpsRecord, today: string): KeepLetter | null {
  if (!isOurs(record)) return null
  const lastAny = Object.entries(record.notices ?? {}).reduce((m, [k, v]) => (k.startsWith('keep:') && v > m ? v : m), '')
  const quiet = lastAny ? between(lastAny, today) : 999
  const now: { d: KeepDue; stage: KeepStage; id: string; /** 이것만으로도 글을 보낼 일인가 */ call: boolean }[] = []
  const fresh: { d: KeepDue; id: string }[] = []
  for (const d of keepDues(record, today)) {
    const stages = sentStages(record, d.id)
    const last = [...stages.values()].sort().pop()
    if (d.done) {
      // 다시 신청하셨다고 한 것 — 끝나는 날이 지나면 새 증서를 부탁한다(받으면 끝나는 날이 새로 적혀 저절로 사라진다)
      const at = (answered(record, d.id)?.at ?? '').slice(0, 10)
      if (!isFee(d) && today > addDays(d.ends, 2) && between(d.ends, today) <= LATE_DAYS && !stages.has('new') && (!at || between(at, today) >= REST_DAYS)) fresh.push({ d, id: NOTICE(d.id, 'new') })
      continue
    }
    if (last && between(last, today) < REST_DAYS) continue
    let stage = keepStage(d, today)
    const soonLast = d.by >= today && addDays(d.by, -LAST_DAYS) <= addDays(today, LAST_DAYS)
    const call = stage !== null && !stages.has(stage) && !(d.year && stage === 'late' && between(d.ends, today) < FEE_LATE_AFTER)
    if (stage === null) {
      if (stages.size || d.from > addDays(today, GATHER_DAYS)) continue
      stage = 'ready'
    } else if (stage === 'ready' && soonLast) stage = 'last'
    if (stages.has(stage)) continue
    now.push({ d, stage, id: NOTICE(d.id, stage), call })
  }
  if (!now.some((x) => x.call) && !fresh.length) return null
  const soon = now.some((x) => x.call && !isFee(x.d) && x.d.by >= today && between(today, x.d.by) <= REST_SOON)
  if (quiet < (soon ? REST_SOON : REST_DAYS)) return null
  const certs = now.filter((x) => !isFee(x.d) && x.d.right.kind !== 'trademark')
  const marks = now.filter((x) => !isFee(x.d) && x.d.right.kind === 'trademark')
  const fees = now.filter((x) => isFee(x.d))
  const rights = [...marks, ...fees]
  const rightWord = rights.every((x) => x.d.right.kind === 'patent') ? '특허' : rights.every((x) => x.d.right.kind === 'trademark') ? '상표' : '등록 권리'
  const names = now.length + fresh.length
  const lines: string[] = []
  if (now.length) {
    // D-1139 모두 앞서 알려 드린 것이면 같은 글을 되풀이하지 않는다 — 왜 또 연락드리는지를 먼저
    const again = now.every((x) => sentStages(record, x.d.id).size > 0)
    const first = `가지고 계신 ${certs.length ? (rights.length ? `인증과 ${rightWord}` : '인증') : rightWord} 가운데 챙기실 때가 된 것이 있어 알려 드립니다.`
    lines.push(!again ? first : now.some((x) => x.stage === 'late') ? '지난번에 알려 드린 것 가운데 날짜가 지난 것이 있어 확인차 다시 연락드립니다.' : '지난번에 알려 드린 것의 마지막 날이 가까워져 한 번 더 알려 드립니다.', '', ...now.map((x) => `· ${keepLine(x.d, x.stage, today)}`))
    if (certs.some((x) => x.d.right.kind === 'venture' && x.stage !== 'late')) lines.push('', '벤처기업 확인으로 세금을 감면받고 계시면, 확인이 끊긴 채로 그 해가 끝나지 않게 하셔야 계속 받으실 수 있습니다.')
    if (certs.some((x) => x.stage !== 'late')) lines.push('', `${rights.length ? '인증을 ' : ''}이어 가실 생각이시면 답장 주세요. 준비하실 서류를 정리해서 보내 드리겠습니다.`)
    if (marks.length) lines.push('', '상표 갱신은 맡기신 특허사무소에 먼저 확인해 보시기 바랍니다.')
    if (fees.length) lines.push('', `특허사무소에 맡겨 두셨으면 냈는지만 확인해 보시면 됩니다. 이미 내셨으면 답장 주세요.${fees.some((x) => x.d.year) ? ' 다음 해 몫을 챙기도록 적어 두겠습니다.' : ''}`)
  }
  if (fresh.length) lines.push(...(lines.length ? [''] : []), `${fresh.map((x) => x.d.right.name).join(' · ')} 새로 받으셨으면 한 장 보내 주세요. 다음에 끝나는 날을 적어 두고 미리 알려 드리겠습니다.`)
  const first = now[0]?.d
  const head = first ? `${first.year ? `${KEEP_RULES[first.right.kind].label} 연차료` : first.half ? '상표 등록료' : first.right.name} ${md(first.ends)}까지` : `새 ${fresh[0].d.right.name} 부탁`
  return { ids: [...now, ...fresh].map((x) => x.id), urgent: now.some((x) => x.call && (x.stage !== 'ready' || between(x.d.from, today) >= REST_DAYS)), title: `${head}${names > 1 ? ` 외 ${names - 1}건` : ''}`, lines }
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
    const fee = isFee(d)
    const left = between(today, d.ends)
    const when =
      left < 0
        ? `${md(d.ends)}에 ${fee ? '내는 날이 지났어요' : '끝났어요'}${d.graceOn && today <= d.graceOn ? ` — ${md(d.graceOn)}까지는 ${fee ? '더 내고 낼' : '다시 신청할'} 수 있어요` : ''}`
        : `${md(d.ends)}까지 — ${left ? `${left}일 남음` : '오늘'}${d.by !== d.ends ? ` · ${today > d.by ? `신청할 날(${md(d.by)})이 지났어요` : `${md(d.by)}까지 신청해야 이어져요`}` : ''}`
    return [{ id: keepAskId(d.id), due: d, title: d.year ? `${d.right.name} — ${d.year}년차 연차료 내셨나요?` : d.half ? `${d.right.name} — 나눠 낸 등록료의 두 번째 몫, 내셨나요?` : `${d.right.name} — 다시 신청하셨나요?`, why: `${when} · ${md(told)}에 알려 드렸어요`, yes: d.year ? '네, 냈어요' : d.half ? '네, 낼 것 없어요' : '네, 신청했어요' }]
  })
}

/** 신청했다 · 냈다고 적기 · 지우기 — 확인할 것의 [네] 와 같은 칸 */
export const withKeepDone = (record: ClientOpsRecord, dueId: string, now: string): ClientOpsRecord => ({ ...record, decided: { ...(record.decided ?? {}), [keepAskId(dueId)]: { a: 'yes', at: now } } })
export const withKeepUndone = (record: ClientOpsRecord, dueId: string): ClientOpsRecord => {
  const decided = { ...(record.decided ?? {}) }
  for (const k of Object.keys(decided)) if (k.startsWith('ask:keep:') && sameDue(k, dueId)) delete decided[k]
  return { ...record, decided }
}

/* ------------------------------------------------------------------ */
/* 날짜 적기                                                             */
/* ------------------------------------------------------------------ */

const labelOf = (f: Pick<CustomProfileField, 'label'>): string => f.label.trim()
/** 비어 있는 칸 이름 — '특허' 가 있으면 '특허 2' */
const freeLabel = (record: ClientOpsRecord, base: string): string => {
  const used = new Set(record.customFields.map(labelOf))
  if (!used.has(base)) return base
  for (let i = 2; ; i += 1) if (!used.has(`${base} ${i}`)) return `${base} ${i}`
}

/** 이 권리 하나만 적힌 회사 정보 칸 — 여러 건이 적힌 칸이면 null(그 칸은 건드리지 않고 이 권리의 칸을 새로 만든다) */
function ownField(record: ClientOpsRecord, right: KeepRight): CustomProfileField | null {
  const no = numberOf(right)
  const mine = record.customFields.filter((f) => {
    const { kinds, more } = kindsOf(labelOf(f))
    if (kinds.length !== 1 || (more && !isManyKind(right.kind))) return false
    if (!no) return kinds[0] === right.kind && !rightNumbers(tidyNumbers(f.value)).length
    const nos = rightNumbers(tidyNumbers(f.value)).map((x) => x.no)
    return nos.length ? nos.length === 1 && nos[0] === no : rightNumbers(tidyNumbers(labelOf(f))).some((x) => x.no === no)
  })
  if (no) return mine[0] ?? null
  const named = mine.filter((f) => labelOf(f) === right.field.trim())
  // 같은 이름의 칸이 둘이면 적힌 날이 같은 칸
  if (isManyKind(right.kind)) return named.length === 1 ? named[0] : (named.find((f) => readReg(tidyNumbers(f.value), false, withoutNames).reg === right.regOn) ?? null)
  return named[0] ?? mine[0] ?? null
}

const dayKey = (r: KeepRight): string => `${r.id} ${r.until} ${r.regOn} ${r.filedOn}`
/** 그 권리의 칸에 글을 적는다 — 여러 건이 적힌 칸이면 그 건의 조각만, 그래도 그대로 읽히지 않으면 그 권리의 칸을 새로 */
function withOwnText(record: ClientOpsRecord, right: KeepRight, makeId: () => string, write: (text: string, no: string) => string): ClientOpsRecord {
  const no = numberOf(right)
  const at = ownField(record, right)
  if (!at && no) {
    const others = keepRights(record).filter((r) => r.id !== right.id).map(dayKey).sort().join()
    for (const f of record.customFields) {
      if (!kindsOf(labelOf(f)).kinds.length) continue
      const value = tidyNumbers(f.value)
      const part = rightTexts(value).find((x) => x.no === no)?.text.trim()
      const from = part ? value.indexOf(part) : -1
      if (!part || from < 0) continue
      const wrote = write(part, no)
      if (wrote.includes(OLD_NOTE)) continue
      const next = { ...record, customFields: record.customFields.map((x) => (x === f ? { ...x, value: `${value.slice(0, from)}${wrote}${value.slice(from + part.length)}` } : x)) }
      const got = keepRights(next)
      // 그 건만 바뀌고 나머지가 그대로일 때만
      if (got.filter((r) => r.id !== right.id).map(dayKey).sort().join() === others && got.some((r) => r.id === right.id && !r.ask && dayKey(r) !== dayKey(right))) return next
    }
  }
  if (at) return { ...record, customFields: record.customFields.map((f) => (f === at ? { ...f, value: write(tidyNumbers(f.value), no) } : f)) }
  const rule = KEEP_RULES[right.kind]
  const shared = record.customFields.some((f) => labelOf(f) === right.field.trim())
  const label = freeLabel(record, no && (shared || !right.field.trim()) ? `${rule.field} ${no}` : !no && !shared ? right.field.trim() || rule.field : no ? right.field.trim() : rule.field)
  return { ...record, customFields: [...record.customFields, { id: makeId(), group: 'credential', label, value: write(no ? `등록번호 ${no}` : '', no) }] }
}
/** 번호를 모르는 권리는 등록한 날이 열쇠다 — 날을 고치면 보낸 표시 · 답도 따라간다 */
function withKeyMoved(record: ClientOpsRecord, from: string, to: string): ClientOpsRecord {
  if (from === to) return record
  const move = <T,>(box: Record<string, T> | undefined): Record<string, T> | undefined => (box ? Object.fromEntries(Object.entries(box).map(([k, v]) => [k.replace(new RegExp(`^(ask:)?keep:${from}@`), `$1keep:${to}@`), v])) : box)
  return { ...record, ...(record.notices ? { notices: move(record.notices) } : {}), ...(record.decided ? { decided: move(record.decided) } : {}) }
}

/** 회사 정보 칸에 끝나는 날(연차료를 내는 것은 등록일)을 적는다 — 그 권리의 날짜만 바꾼다(같은 칸의 다른 번호 · 적혀 있던 메모는 그대로) */
export function withKeepDate(record: ClientOpsRecord, right: KeepRight, date: string, makeId: () => string): ClientOpsRecord {
  if (!DAY.test(date)) return record
  const byReg = Boolean(KEEP_RULES[right.kind].yearly)
  const next = withOwnText(record, right, makeId, (text, no) => (byReg ? withRegDay(text, no, date, withoutNames) : isManyKind(right.kind) ? withRightEnd(text, no, date, withoutNames) : withEndDay(text, date, withoutNames)))
  return isManyKind(right.kind) && !numberOf(right) ? withKeyMoved(next, right.id, `${right.kind}-${byReg ? date : right.regOn || date}`) : next
}
/** 출원한 날 — 언제까지 연차료를 내는지 정하는 날 */
export const withKeepFiled = (record: ClientOpsRecord, right: KeepRight, date: string, makeId: () => string): ClientOpsRecord => (DAY.test(date) ? withOwnText(record, right, makeId, (text, no) => withFiledDay(text || (right.regOn ? `등록일 ${right.regOn}` : ''), no, date, withoutNames)) : record)
/** 적은 날이 그대로 읽히나 — 서류함의 다른 날짜가 이기고 있으면 '적었어요' 라고 하지 않는다 */
export const keepReads = (record: ClientOpsRecord, kind: KeepKind, date: string): boolean => keepRights(record).some((r) => r.kind === kind && !r.ask && (r.until === date || r.regOn === date))

/** [하나 더 적기] 로 적은 것 — 번호를 모르는 특허가 이미 있으면 그 칸을 덮지 않고 새 칸에 */
export function withKeepAdded(record: ClientOpsRecord, kind: KeepKind, no: string, date: string, makeId: () => string): { record: ClientOpsRecord; name: string } {
  const rule = KEEP_RULES[kind]
  const many = isManyKind(kind)
  const have = keepRights(record).find((r) => r.kind === kind && (many ? no !== '' && numberOf(r) === no : true))
  const label = many ? freeLabel(record, no && record.customFields.some((f) => labelOf(f) === rule.field) ? `${rule.field} ${no}` : rule.field) : rule.field
  const made: KeepRight = have ?? { id: many && no ? `${kind}-${no}` : kind, kind, name: many && no ? `${rule.label} 제${no}호` : rule.label, field: label, until: '', regOn: '', filedOn: '', paidTo: '' }
  return { record: withKeepDate(record, made, date, makeId), name: made.name }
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
      if (d.half) return `${d.right.name} 등록료를 5년씩 나눠 내기로 하셨어요? 그러셨으면 ${say(d.ends, today)}까지 두 번째 몫을 내셔야 이어져요.`
      if (d.doubt) return `${d.right.name} ${d.doubt}년차 연차료를 내셨는지 확인하지 못했어요. 권리가 그대로인지 특허사무소에 물어보셨어요?`
      if (rule.yearly) return d.ends < today ? `${d.right.name} ${d.year}년차 연차료는 내셨어요? ${say(d.graceOn, today)}이 지나면 권리가 없어져요.` : `${d.right.name} ${d.year}년차 연차료를 ${say(d.ends, today)} 전까지 내셔야 하는데, 특허사무소에서 챙겨 주고 있으세요?`
      if (d.ends < today) return `${josa(d.right.name, '이/가')} ${say(d.ends, today)}에 끝난 것으로 되어 있는데, 다시 받으셨어요?`
      return `${josa(d.right.name, '이/가')} ${say(d.ends, today)}까지예요. ${d.oldRule ? `${say(d.by, today)}까지는 다시 신청하셔야 이어지는데, 준비하고 계세요?` : rule.byDays ? (today > d.by ? '다시 신청할 날이 이미 지나서 바로 신청하셔야 하는데, 준비하고 계세요?' : `${say(d.by, today)}까지는 다시 신청하셔야 이어지는데, 준비하고 계세요?`) : '그 전에 다시 받으셔야 하는데, 이어 가실 생각이세요?'}`
    })
  const blank = keepUnknown(record, today)[0]
  return [
    ...near,
    ...(blank
      ? [
          blank.why === 'text'
            ? `${josa(blank.name, '을/를')} 받으셨어요? 받으셨으면 ${KEEP_RULES[blank.kind].yearly ? '등록증' : '증서'} 사진을 보내 주세요. 날짜를 적어 두고 미리 알려 드릴게요.`
            : blank.why === 'filed' || blank.why === 'old'
              ? `${blank.name} 등록증을 보여 주시겠어요? 연차료를 언제까지 내셔야 하는지 확인해 드릴게요.`
              : blank.why === 'renewed'
                ? `${josa(blank.name, '은/는')} 등록한 지 10년이 넘었는데, 갱신하셨어요?`
                : KEEP_RULES[blank.kind].yearly
                  ? `${josa(blank.name, '은/는')} 언제 등록하셨어요? 등록증을 보여 주시면 해마다 내는 연차료를 챙겨 드릴게요.`
                  : `${josa(blank.name, '은/는')} 언제까지예요? 끝나기 전에 미리 알려 드릴게요.`,
        ]
      : []),
  ]
}

export interface KeepDay {
  id: string
  on: string
  title: string
  detail: string
}

/** 이 서류 칸이 가리키는 인증 · 권리의 날인가 — 제안서에 '서류 만료' 대신 '다시 신청할 마지막 날' 만 놓으려고 */
export const isKeepDayOf = (label: string, keepId: string): boolean => kindsOf(docName(label)).kinds.some((k) => keepId.startsWith(`keep:${k}`))

/** 일정 · 1년 일정표에 올릴 날 — 다시 신청할 마지막 날 · 연차료 내는 날(지난 것 · 답한 것은 뺀다) */
export function keepDays(record: ClientOpsRecord, today: string, /** 계약 전 고객도 — 제안서에 넣을 날을 고를 때만(D-1113) */ before = false): KeepDay[] {
  if (!isOurs(record) && !(before && record.archivedAt === null)) return []
  // 기업인증 화면에서 붙인 갱신 일정 · 서류함 칸의 '만료' 줄이 같은 날을 말하면 한 번만. 다시 신청할 마지막 날은 거기 없으므로 남긴다
  const attached = (record.toolResults ?? []).filter((r) => r.toolKey === 'cert-os').flatMap((r) => r.deadlines)
  const docEnds = new Set(
    allDocumentMetas(record).flatMap((m) => {
      const st = record.documents?.[m.key]
      return st?.received && st.validUntil ? kindsOf(docName(m.label)).kinds.map((k) => `${k}@${st.validUntil}`) : []
    }),
  )
  return keepDues(record, today)
    .filter((d) => !d.done)
    .flatMap((d) => {
      const rule = KEEP_RULES[d.right.kind]
      if (rule.yearly) return [{ id: d.id, on: d.ends, title: `${d.right.name} ${d.year}년차 연차료 내는 날`, detail: `지나도 ${md(d.graceOn)}까지는 더 내고 낼 수 있어요 · 그 뒤에는 권리가 없어져요` }]
      if (d.half) return [{ id: d.id, on: d.ends, title: `${d.right.name} 등록료 두 번째 몫 내는 날`, detail: '5년씩 나눠 냈을 때만 — 한 번에 냈으면 할 일이 없어요' }]
      const on = d.by >= today ? d.by : d.ends
      if (on === d.ends && docEnds.has(`${d.right.kind}@${d.ends}`)) return []
      if (attached.some((x) => x.date === on && x.title.includes(KEEP_RULES[d.right.kind].field))) return []
      if (d.oldRule) return [{ id: d.id, on, title: `${d.right.name} 다시 신청할 마지막 날`, detail: `${md(d.ends)}에 끝나요 — 2월 21일부터는 만료 140일 전까지 신청하도록 바뀌어요` }]
      return [{ id: d.id, on, title: d.by >= today && rule.byDays ? `${d.right.name} 다시 신청할 마지막 날` : `${d.right.name} 끝나는 날`, detail: rule.byDays && d.by >= today ? `${md(d.ends)}에 끝나요 — 만료 ${rule.byDays}일 전까지 신청해야 이어져요` : d.by < today && rule.byDays ? '신청할 날이 지났어요 — 바로 신청해야 해요' : '끝나기 전에 다시 받아야 이어져요' }]
    })
    .filter((x) => x.on >= today)
}
