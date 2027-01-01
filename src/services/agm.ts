/**
 * D-1109 정기 주주총회 준비 — 총회를 열기 전에 정하실 것을 그 회사 기록에 맞춰 한 통으로, 끝난 뒤에는 등기까지.
 *
 * 결산이 끝나고 석 달은 임원 임기 · 보수 한도 · 배당 · 퇴직금 규정을 정하는 때다. OS 는 1년 일정표에 '정기주주총회' 한 줄만 있었고,
 * 무엇을 언제까지 정해야 하는지 · 이 회사 임원 임기가 이번 총회로 끝나는지는 말해 주지 않았다.
 *
 *  - 기준: 조문 원문으로 확인한 것만(2027.1.1 시행 판 — AGM_LAW). 상법 제363조(알리는 날) · 제365조 · 제383조(이사 임기) · 제388조(보수) · 제410조(감사 임기) ·
 *    제373조(의사록) · 제183조 · 제317조 ④(바뀐 임원 2주 안 등기) · 제449조(재무제표 승인) · 제462조(배당), 법인세법 시행령 제43조(상여금) · 제44조(퇴직금), 법인세법 제119조(주식 변동)
 *  - 감사의 임기는 '3년' 이 아니라 **3년 안에 오는 마지막 결산의 정기총회가 끝날 때까지**다 — 취임일 + 3년으로 세면 등기가 늦는다(registryTax officerEndsWith)
 *  - 총회 날은 회사가 정한다 — 우리는 결산 뒤 석 달 되는 달의 말일(법인세 신고도 이때)까지로 본다
 *  - 글: 정하실 것만. 얼마를 배당하라 · 급여를 올려라는 말 0 · 등기 · 의사록 작성을 저희가 해 드린다는 말 0(법무사 · 세무사의 일) · 잉여금 같은 숫자는 '나만 보기'(inner)에만
 * 규칙 글(AI 아님) · 순수 함수.
 */
import { localDateOf } from '../lib/appClock'
import { businessTypeOf } from '../tools/shared/clientPrefill'
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { allDocumentMetas } from './clientOpsDocuments'
import { CUSTOM_FACT_PREFIX, customFactValue, directorYearsOf, formatWon, parseWonInput, usableFactValue } from './customerFacts'
import { customerWho } from './customerWho'
import { finYearsOf } from './finYears'
import { settleMonthOf } from './fiscalMonth'
import { GREET_PREFIX, GREET_WORD } from './greetMark'
import type { GreetRow, GreetSeason } from './greeting'
import { leftAs } from './leftClient'
import { talkedOn, type ContactTouch } from './recontact'
import { isAuditor, officerEndsWith, officerTermsOf } from './registryTax'
import { noShares } from './yearDates'

/** 며칠 전부터 · 며칠 전까지(열흘 · 2주 전에 알려야 해서 그 뒤에는 늦다) */
export const AGM_AHEAD = 60
export const AGM_LATE = 14
export const AGM_LAW = '상법 제363조 · 제365조 · 제383조 · 제388조 · 제410조 · 제449조 · 제462조'
export const AGM_TAX_LAW = '법인세법 시행령 제43조 · 제44조'
export const AGM_CHECKED_ON = '2027-01-01'

/** 등기부등본에서 읽은 임원 임기가 있는 회사 정보 칸 */
const OFFICER_LABEL = '임원 임기'

const addDays = (ymd: string, n: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const between = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
/** y 년 m 월(1부터 · 12를 넘으면 다음 해로)의 말일 */
const monthEnd = (y: number, m: number): string => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
const dayText = (d: string): string => `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

export interface AgmOfficer {
  role: string
  name: string
  /** 이번 임기가 끝나는 날 */
  ends: string
  /**
   * meeting 이번 총회로 끝남(감사) · before 결산한 뒤 총회를 여는 때 앞에(정관에 따라 총회까지 늘어난다) · early 결산하기도 전에(총회를 따로 열어야 한다) ·
   * after 이번 총회 뒤 · 다음 총회 전에 · past 등기부로는 벌써(오늘보다 앞)
   */
  when: 'meeting' | 'before' | 'early' | 'after' | 'past'
  /** 지난 두 달 안에 그분 임기 이야기를 글로 드렸다 */
  told?: boolean
}

export interface AgmPlan {
  /** 결산한 날 */
  closesOn: string
  /** 총회를 마칠 때(결산 뒤 석 달 되는 달의 말일) */
  by: string
  mark: string
  /** 결산월을 몰라 12월 결산으로 봤다 */
  guess: boolean
  /** null 이면 임원 임기를 모른다(등기부등본이 없다) */
  officers: AgmOfficer[] | null
  /** 정관의 이사 임기를 안다 */
  termKnown: boolean
  /** 임원 퇴직금 기준을 본 적이 없다 */
  noRetireRule: boolean
  /** 가장 최근 결산의 쌓아 둔 이익 — 모르면 null */
  retained: { year: number; won: number } | null
  /** 자본금 10억 원 미만인가 — 모르면 null */
  small: boolean | null
}

/** 주주총회를 여는 회사인가 — 주식회사 yes · 개인 · 유한회사 · 조합 no · 사업자 종류를 모르면 null */
export function holdsAgm(record: ClientOpsRecord): boolean | null {
  const t = businessTypeOf(record)
  return t === 'corporation' ? !noShares(record.companyName) : t === 'individual' || noShares(record.companyName) ? false : null
}

/** 이 회사의 다음 정기총회 — 주식회사가 아니거나, 법인인지 모르거나, 아직 결산한 적이 없으면 null */
export function nextAgm(record: ClientOpsRecord, today: string): { closesOn: string; by: string; mark: string; guess: boolean } | null {
  if (businessTypeOf(record) !== 'corporation' || noShares(record.companyName)) return null
  const told = settleMonthOf(record)
  const m = told ?? 12
  const founded = usableFactValue(record, 'establishedAt')
  const y = Number(today.slice(0, 4))
  for (const year of [y - 1, y, y + 1]) {
    const by = monthEnd(year, m + 3)
    const closesOn = monthEnd(year, m)
    if (by < today || (founded && founded > closesOn)) continue
    return { closesOn, by, mark: `${GREET_PREFIX}${closesOn.slice(0, 4)}-agm`, guess: told === null }
  }
  return null
}

const hasDoc = (r: ClientOpsRecord, re: RegExp): boolean => allDocumentMetas(r).some((m) => re.test(m.label) && !!r.documents?.[m.key]?.received)

/** 임원마다 임기가 끝나는 날 — 다음 총회 전까지 끝나는 분만(그 뒤는 그때) */
function officersFor(record: ClientOpsRecord, a: { closesOn: string; by: string }, today: string): AgmOfficer[] | null {
  const terms = officerTermsOf(customFactValue(record, OFFICER_LABEL))
  if (!terms.length) return null
  const years = directorYearsOf(record)
  const settle = Number(a.closesOn.slice(5, 7))
  const next = monthEnd(Number(a.by.slice(0, 4)) + 1, Number(a.by.slice(5, 7)))
  return terms.flatMap((t): AgmOfficer[] => {
    const ends = officerEndsWith(t, years, settle)
    if (ends >= next) return []
    const audit = isAuditor(t.role)
    const when = audit && ends > a.closesOn && ends <= a.by ? 'meeting' : ends < today ? 'past' : ends < a.closesOn ? 'early' : ends <= a.by ? 'before' : 'after'
    // 감사는 총회로 끝난다 — 이번 총회가 아니면 그때 이야기한다
    if (audit && (when === 'after' || when === 'early')) return []
    const sent = record.notices?.[`officer:${ends}`]
    return [{ role: t.role, name: t.name, ends, when, ...(sent && between(sent, today) <= 60 ? { told: true } : {}) }]
  })
}

/** 임원마다 이번 임기가 끝나는 날 — 등기부등본에서 읽은 분 모두(물었을 때) */
export function officerList(record: ClientOpsRecord): { role: string; name: string; ends: string; meeting: boolean }[] {
  const years = directorYearsOf(record)
  const settle = settleMonthOf(record) ?? 12
  return officerTermsOf(customFactValue(record, OFFICER_LABEL))
    .map((t) => ({ role: t.role, name: t.name, ends: officerEndsWith(t, years, settle), meeting: isAuditor(t.role) }))
    .sort((a, b) => a.ends.localeCompare(b.ends))
}

export function agmPlanOf(record: ClientOpsRecord, today: string): AgmPlan | null {
  const a = nextAgm(record, today)
  if (!a) return null
  const fin = finYearsOf(record).filter((f) => !f.months && f.values.retainedEarnings !== undefined).sort((x, y) => y.year - x.year)[0]
  const cap = parseWonInput(customFactValue(record, '자본금')) ?? 0
  const mult = (record.taxProfile?.retireMult ?? '').trim()
  return {
    ...a,
    officers: officersFor(record, a, today),
    termKnown: directorYearsOf(record) !== null,
    noRetireRule: !mult && !hasDoc(record, /퇴직\s*금[^,]*규정|임원\s*보수\s*규정/),
    retained: fin ? { year: fin.year, won: fin.values.retainedEarnings ?? 0 } : null,
    small: cap > 0 ? cap < 1_000_000_000 : null,
  }
}

/* ------------------------------------------------------------------ */
/* 글                                                                   */
/* ------------------------------------------------------------------ */

const REDO = '다시 맡으시거나 새로 뽑으시면 새 임기가 시작되는 날부터 2주 안에 등기하셔야 합니다.'
const STRETCH = '정관에 ‘정기총회가 끝날 때까지 늘린다’ 는 말이'

/** 임원 임기 — 같은 날 끝나는 분은 한 줄로. 아무 일도 없으면 빈 줄 */
function officerLines(p: AgmPlan): string[] {
  if (p.officers === null) return ['임원 임기 — 등기부등본에서 마지막 취임(중임) 날짜를 봐 주세요. 이사의 임기는 3년을 넘지 못하고, 연임하셔도 2주 안에 등기하셔야 합니다. 등기부등본을 보내 주시면 날짜를 세어 드리겠습니다.']
  if (!p.officers.length) return []
  const groups: AgmOfficer[][] = []
  for (const o of [...p.officers].sort((x, y) => x.ends.localeCompare(y.ends))) {
    const same = groups.find((g) => g[0].when === o.when && g[0].ends === o.ends && !g[0].told === !o.told)
    if (same) same.push(o)
    else groups.push([o])
  }
  const say = (g: AgmOfficer[]): string => {
    const o = g[0]
    const who = `${g.map((x) => `${x.role} ${x.name}님`).join(' · ')} 임기가`
    const day = dayText(o.ends)
    // 결산한 뒤 총회 전에 끝나는 임기는 정관에 따라 총회까지 늘어난다
    if (o.when === 'meeting') return `${who} 이번 총회로 끝납니다.`
    if (o.when === 'past') return `${who} 받아 둔 등기부등본으로는 ${day}에 끝난 것으로 보입니다.${o.ends >= p.closesOn ? ` ${STRETCH} 있으면 이번 총회까지이고, 없으면 바로 정하고 등기하셔야 합니다.` : ''} 이미 등기하셨으면 새 등기부등본을 보내 주세요.`
    if (o.told) return `지난번에 말씀드린 ${who} ${day}에 끝납니다.`
    if (o.when === 'before') return `${who} ${day}에 끝납니다. ${STRETCH} 없으면 그 전에 정하셔야 합니다.`
    if (o.when === 'early') return `${who} ${day}에 끝납니다. 이번 정기총회보다 앞이라 그 전에 주주총회를 따로 열어 정하셔야 합니다.`
    return `${who} ${day}에 끝납니다. 이번 총회에서 미리 정할 수 있는지 법무사께 확인해 보세요.`
  }
  return [`임원 임기 — ${groups.map(say).join(' ')} ${REDO}`]
}

const PAY = '임원 보수 — 정관에 금액이 없으면 총회에서 한도를 정합니다. 임원께 상여금을 드릴 계획이면 지급 기준도 같이 정해 두세요. 기준을 넘긴 상여금은 회사 비용으로 인정되지 않습니다.'
const RETIRE = '임원 퇴직금 — 정관이나 정관에서 맡긴 규정에 기준이 없으면 회사 비용으로 인정되는 금액이 줄어들 수 있습니다. 없으시면 이번에 정관에 넣을 수 있습니다.'

/** 12월 결산은 '2026년' · 3월 결산은 '2027년 3월 결산' */
const yearOfBooks = (p: Pick<AgmPlan, 'closesOn'>): string => `${p.closesOn.slice(0, 4)}년${p.closesOn.slice(5, 7) === '12' ? '' : ` ${Number(p.closesOn.slice(5, 7))}월 결산`}`

export function agmItems(p: AgmPlan): string[] {
  return [
    `${yearOfBooks(p)} 재무제표 승인 — 결산이 언제 끝나는지 세무사께 먼저 확인해 주세요.`,
    ...officerLines(p),
    PAY,
    ...(p.retained && p.retained.won <= 0 ? [] : ['배당 — 하실지, 하신다면 얼마로 하실지 정합니다.']),
    ...(p.noRetireRule ? [RETIRE] : []),
  ]
}

const notify = (p: AgmPlan): string =>
  p.small === false
    ? '총회 날 2주 전까지 주주분들께 글로 알리셔야 합니다.'
    : `총회 날 ${p.small ? '10일' : '2주(자본금 10억 원 미만이면 10일)'} 전까지 주주분들께 글로 알리셔야 합니다. ${p.small ? '' : '자본금 10억 원 미만인 회사는 '}주주 모두가 동의하시면 이 절차 없이 여실 수 있습니다.`

/** 고객에게 보낼 글 */
export function agmText(record: ClientOpsRecord, p: AgmPlan, today: string, sender = '', extra = ''): string {
  const me = sender.trim()
  const year = p.by.slice(0, 4) === today.slice(0, 4) ? '' : `${p.by.slice(0, 4)}년 `
  return [
    `안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`,
    `${p.guess ? '12월 결산이시면' : `${Number(p.closesOn.slice(5, 7))}월 결산이시라`} 정기 주주총회를 보통 ${year}${Number(p.by.slice(5, 7))}월까지 여십니다. 총회 전에 정하실 것을 적어 드립니다.`,
    '',
    ...agmItems(p).map((t, i) => `${i + 1}. ${t}`),
    '',
    notify(p),
    `정하신 것은 의사록으로 남기고 의장과 출석한 이사가 서명하거나 도장을 찍으셔야 합니다. ${p.closesOn.slice(5, 7) === '12' ? `${p.closesOn.slice(0, 4)}년에` : '이번 사업연도에'} 주식을 사고팔거나 물려주셨으면 법인세 신고 때 같이 내야 하니 세무사께도 알려 주세요.`,
    '',
    '올해 급여 · 상여 · 배당을 바꾸실 생각이 있으시면 총회 날을 잡기 전에 말씀해 주세요. 마치신 뒤 의사록과 새 등기부등본을 보내 주시면 다음 임기도 챙겨 두겠습니다.',
    ...(extra.trim() ? [extra.trim()] : []),
    '감사합니다.',
  ].join('\n')
}

/** 얼굴 보고 부르는 말 — '대표이사님' 대신 '대표님' */
const roleSay = (role: string): string => (role === '대표이사' ? '대표' : role)

/** 만나서 할 말 — 총회 석 달 전부터 끝날 때까지. 이미 보낸 글과 같은 내용이라도 얼굴 보고 여쭐 것만 */
export function agmTalk(record: ClientOpsRecord, today: string): string[] {
  const p = agmPlanOf(record, today)
  if (!p || between(today, p.by) > 90) return []
  const m = Number(p.by.slice(5, 7))
  const first = p.officers?.find((o) => o.when !== 'after') ?? p.officers?.[0]
  return [
    `${m}월 주주총회에서 올해 임원 보수 한도를 정하시는데, 대표님 급여나 상여를 바꾸실 생각이 있으세요?`,
    ...(first ? [first.when === 'past' ? `${roleSay(first.role)}님 임기가 등기부등본으로는 지난 것으로 보이는데, 연임하시고 등기까지 마치셨어요?` : `${roleSay(first.role)}님 임기가 ${first.when === 'meeting' ? '이번 총회로' : `${Number(first.ends.slice(5, 7))}월에`} 끝나는데, 계속 맡으시나요? 새 임기가 시작되면 2주 안에 등기하셔야 해요.`] : []),
    ...(p.officers === null ? ['등기부등본을 마지막으로 떼어 보신 게 언제세요? 임원 임기가 3년이라, 지나면 연임하셔도 등기를 다시 하셔야 해요.'] : []),
    ...(p.noRetireRule ? ['정관에 임원 퇴직금 기준이 들어 있으세요? 없으면 나중에 퇴직금을 받으실 때 회사 비용으로 다 인정받지 못하실 수 있어요.'] : []),
    ...(p.retained && p.retained.won > 0 ? ['그동안 배당을 하신 적이 있으세요? 이번 총회가 배당을 정하시는 자리예요.'] : []),
  ]
}

/** 나만 보기 — 총회를 계기로 이어질 이야기(구독 고객 화면에는 그리지 않는다) */
export function agmInner(p: AgmPlan): string[] {
  return [
    ...(p.retained ? [`${p.retained.year}년 미처분이익잉여금 ${formatWon(p.retained.won)} — ${p.retained.won > 0 ? '배당 · 급여를 어떻게 나눌지 절세 설계로 이어 보세요' : '쌓아 둔 이익이 없어 배당 이야기는 뺐어요'}`] : []),
    ...(p.noRetireRule ? ['임원 퇴직금 규정을 받은 적이 없어요 — 정관 · 규정 정비를 제안할 자리예요'] : []),
  ]
}

function careLines(p: AgmPlan, early: number): string[] {
  return [
    early > 0 ? `총회까지 아직 ${early}일쯤 남았어요 — 가까워지면 오늘 화면에서 다시 알려 드려요` : '',
    p.guess ? '결산월이 기록에 없어 12월 결산으로 봤어요 — 다르면 회사 정보에 적어 주세요' : '',
    p.officers?.some((o) => o.when !== 'meeting') && !p.termKnown ? '이사 임기를 3년으로 셌어요 — 정관에 2년으로 적힌 회사도 있어요(정관을 서류함에 넣으면 다시 세요)' : '',
    p.officers?.some((o) => o.when === 'past') ? '받아 둔 등기부등본이 오래된 것일 수 있어요 — 그사이 등기하셨는지 먼저 여쭤보세요' : '',
  ].filter(Boolean)
}

/* ------------------------------------------------------------------ */
/* 한 분씩 보내기(오늘 ?greet=agm)                                        */
/* ------------------------------------------------------------------ */

export function agmSeason(today: string, wide = false): GreetSeason {
  const y = today.slice(0, 4)
  return { kind: 'agm', id: `${GREET_PREFIX}${y}-agm`, word: GREET_WORD.agm, from: `${y}-01-01`, until: `${y}-12-31`, day: `${y}-01-01`, back: '', ...(wide ? { wide: true } : {}) }
}

/** 계약 중인 고객(켠 채) → 계약이 끝난 고객 · 이야기 나눈 분(꺼 둔 채) */
export function agmRows(records: readonly ClientOpsRecord[], season: GreetSeason, today: string, sender = '', extra = '', touch?: ReadonlyMap<string, ContactTouch> | null): GreetRow[] {
  const near: { r: ClientOpsRecord; days: number }[] = []
  for (const r of records) {
    if (r.archivedAt || leftAs(r) || (season.only && season.only !== r.id)) continue
    if (!season.only && contractStageOf(r.status) === 'pre' && !talkedOn(r, touch?.get(r.id))) continue
    const a = nextAgm(r, today)
    if (!a) continue
    const days = between(today, a.by)
    if ((days >= AGM_LATE || season.only) && (season.wide || days <= AGM_AHEAD)) near.push({ r, days })
  }
  const reach = Math.max(AGM_AHEAD, Math.min(...near.map((x) => x.days)) + 1)
  const out: GreetRow[] = []
  for (const { r, days } of near) {
    const p = days > reach ? null : agmPlanOf(r, today)
    if (!p) continue
    const stage = contractStageOf(r.status)
    const early = days > AGM_AHEAD
    const sent = r.notices?.[p.mark] ?? ''
    const ending = (p.officers ?? []).filter((o) => o.when !== 'after').length
    out.push({
      id: r.id,
      ids: [r.id],
      name: r.companyName || '(이름 없음)',
      who: customerWho(r),
      phone: r.contactPhone ?? '',
      group: stage === 'signed' ? 'client' : 'other',
      why: [stage === 'signed' ? '' : stage === 'pre' ? '계약 전' : '계약 끝남', ending ? `임원 임기 ${ending}명` : p.officers === null ? '임원 임기 모름' : '', `${Number(p.by.slice(5, 7))}월 총회`].filter(Boolean).join(' · '),
      text: agmText(r, p, today, sender, extra),
      sentOn: sent && (early || between(sent, p.by) <= AGM_AHEAD + 7) ? sent : '',
      mark: p.mark,
      endsOn: addDays(p.by, -AGM_LATE),
      inner: agmInner(p),
      care: careLines(p, early ? days : 0),
    })
  }
  return out.sort((a, b) => (a.group === b.group ? a.name.localeCompare(b.name, 'ko') : a.group === 'client' ? -1 : 1))
}

/* ------------------------------------------------------------------ */
/* 임원 임기 한 통(오늘 '보낼 안내') — 총회 철이 아닐 때 끝나는 이사 · 끝난 뒤 등기 확인      */
/* ------------------------------------------------------------------ */

/** 임기가 끝나기 며칠 전부터 · 끝난 뒤 며칠까지 */
export const OFFICER_AHEAD = 30
export const OFFICER_AFTER = 45
/** 총회 준비 글에서 말씀드린 지 이만큼 안이면 다시 꺼내지 않는다 */
const OFFICER_TOLD = 45

/**
 * 계약 고객에게만. 총회 준비 글에서 얼마 전에 말씀드린 것은 앞에서 또 보내지 않고, 끝난 뒤에는 등기를 마쳤는지 한 번 묻는다(새 등기부등본이 오면 임기가 새로 적혀 저절로 사라진다).
 * 오래된 등기부등본의 옛 임기로 글이 나가지 않게 끝난 지 45일이 지나면 없다.
 */
export function officerLetter(record: ClientOpsRecord, today: string): { ids: string[]; title: string; lines: string[] } | null {
  if (businessTypeOf(record) !== 'corporation' || noShares(record.companyName) || contractStageOf(record.status) !== 'signed' || record.archivedAt) return null
  const years = directorYearsOf(record)
  const settle = settleMonthOf(record) ?? 12
  // 총회 준비 글을 달포 안에 드렸고 그때 이미 임기를 알고 있었으면 그 글에 들어 있다(등기부등본을 나중에 받았으면 아니다)
  const knownOn = localDateOf(record.factMeta?.[`${CUSTOM_FACT_PREFIX}${OFFICER_LABEL}`]?.updatedAt ?? '')
  const told = Object.entries(record.notices ?? {}).some(([k, v]) => /^greet:\d{4}-agm$/.test(k) && between(v, today) <= OFFICER_TOLD && !(knownOn && knownOn > v))
  const key = (o: { ends: string; done: boolean }): string => `officer:${o.ends}${o.done ? '@done' : ''}`
  /** 결산한 뒤 총회 전에 끝나는 분은 그 총회에서 같이 정한다(정관에 따라 총회까지 늘어난다) */
  const meetingOf = (ends: string): string | undefined =>
    [0, 1].map((n) => Number(ends.slice(0, 4)) - n).flatMap((y) => (monthEnd(y, settle) <= ends && ends <= monthEnd(y, settle + 3) ? [monthEnd(y, settle + 3)] : []))[0]
  const near = officerTermsOf(customFactValue(record, OFFICER_LABEL))
    .flatMap((t) => {
      const ends = officerEndsWith(t, years, settle)
      const audit = isAuditor(t.role)
      // 등기했는지는 총회 달이 지난 뒤에 한 번에 묻는다
      const met = meetingOf(ends)
      const over = between(met ?? ends, today)
      const left = between(today, ends)
      // 감사는 정기총회로 끝난다 — 그 전 이야기는 총회 준비 글이 한다
      if (left >= 0) return left <= OFFICER_AHEAD && !audit && !told ? [{ ...t, ends, done: false, audit, met }] : []
      return over >= 3 && over <= OFFICER_AFTER ? [{ ...t, ends, done: true, audit, met }] : []
    })
    .filter((o) => !record.notices?.[key(o)])
    .sort((a, b) => a.ends.localeCompare(b.ends))
  if (!near.length) return null
  // 끝난 분은 모두 한 통으로 · 곧 끝나는 분은 그날 끝나는 분끼리
  const ended = near.filter((o) => o.done)
  const list = ended.length ? ended : near.filter((o) => o.ends === near[0].ends)
  const md = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
  const say = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
  const ends = list[0].ends
  const who = ended.length
    ? list.map((o) => `${o.role} ${o.name}님(${o.audit ? `${Number(o.ends.slice(5, 7))}월 정기 주주총회` : say(o.ends)})`).join(' · ')
    : list.map((o) => `${o.role} ${o.name}님`).join(' · ')
  return {
    ids: [...new Set(list.map(key))],
    title: ended.length ? `임원 임기 ${[...new Set(list.map((o) => md(o.ends)))].join(' · ')} 끝남 · 등기 확인` : `임원 임기 ${md(ends)}까지`,
    lines: ended.length
      ? [`${who} 임기가 끝나는 것으로 적혀 있어 확인차 연락드립니다.`, '연임하셨거나 새로 뽑으셨으면 새 임기가 시작된 날부터 2주 안에 등기하셔야 합니다. 등기를 마치셨으면 새 등기부등본을 보내 주세요. 다음 임기를 새로 적어 두겠습니다.']
      : [
          `${who} 임기가 ${say(ends)}에 끝납니다${years ? `(정관 임기 ${years}년)` : '(등기부등본 날짜에서 3년)'}.`,
          '계속 맡으시려면 그 전에 주주총회에서 정하시고, 새 임기가 시작되는 날부터 2주 안에 등기하셔야 합니다. 연임하셔도 등기는 새로 하셔야 합니다.',
          ...(list[0].met ? [`${STRETCH} 있으면 ${Number(list[0].met.slice(5, 7))}월 정기총회에서 정하셔도 됩니다.`] : []),
          ...(years ? [] : ['정관에 임기를 2년으로 정한 회사도 있으니 정관을 먼저 확인해 주세요.']),
        ],
  }
}
