/**
 * D-1120 전문가에게 넘긴 일 — 세무사 · 노무사 · 변리사 · 법무사가 맡아야 하는 일을 누구에게 · 언제 · 무엇을 넘겼고, 소식이 왔는지.
 *
 * 예전에는 업무 순서에 '변리사에게 전달하기' 라고만 있고, 누구에게 언제 보냈는지 · 답이 왔는지 남는 곳이 없어 고객이 '그거 어떻게 됐어요?' 하면 카톡을 뒤졌다.
 *
 *  - 대표님께 여쭤보기 전에는 회사 이름을 가린 글로 먼저 묻는다(지역 · 업종 · 규모대까지 — `marketing/clientCase` 의 이름 가림과 같은 재료).
 *    전해도 된다고 하신 뒤에만 회사 이름 · 연락처를 넣는다(넣을 것은 사람이 켠다).
 *  - 소식이 없으면 확인할 것에 한 줄 — 간격은 `nudgeRest`(7일 → 길어도 2주). 여쭤볼 글은 복사 · 문자만(보내지 않는다).
 *  - 들은 소식은 내 화면에만. 고객에게 알릴 글에는 꺼 둔 채로 내민다.
 *  - 소개한 대가를 적는 칸을 만들지 않는다 — 세무사 · 공인노무사의 일을 소개 · 알선하고 대가를 받는 것은 누구든지 할 수 없다
 *    (세무사법 제2조의2 · 제22조의2 · 공인노무사법 제27조의2 · 제28조 — 2027-01-02 확인. 변리사법 · 변호사법은 원문을 못 봐 적지 않는다).
 * 규칙 글이다(AI 아님). 저장은 업체 기록 `handed` 한 칸(DB 변경 0).
 */
import type { ClientOpsRecord, ExpertRole, HandedWork, ServiceKey } from '../types/clientOps'
import { allDocumentMetas } from './clientOpsDocuments'
import { isCustomDocumentKey, serviceStateOf } from '../types/clientOps'
import { documentMeta, serviceMeta } from '../content/clientOpsCatalog'
import { josa } from '../lib/josa'
import { scrubSecrets, withoutMarks } from './clientBulkSecrets'
import { documentStatus } from './clientOpsAlerts'
import { withActivity } from './clientOpsActivity'
import { customerWho } from './customerWho'
import { cutHanded, HANDED_NEWS_MAX } from './handedShape'
import { caseParts, companyCore, personCore } from './marketing/clientCase'
import { nudgeRest } from './nudgeRest'
import { CLOSED_DOC, openDoc } from './openDoc'
import { publicName, sayName } from './sayName'
import { withStepDone } from './workSteps'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const md = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 소식이 없을 때 처음 여쭙는 때 · 그 뒤로 길어도 */
export const HANDED_REST = 7
const HANDED_CAP = 14

export const EXPERTS: Record<ExpertRole, { label: string; /** 이 분들이 맡는 일 보기 */ works: readonly string[] }> = {
  tax: { label: '세무사', works: ['이번 신고에서 빠진 것이 있는지 확인', '경정청구를 할 수 있는지 검토', '결산 · 세금 신고'] },
  labor: { label: '노무사', works: ['고용지원금 신청', '근로계약서 · 취업규칙 검토'] },
  patent: { label: '변리사', works: ['특허 출원', '상표 출원', '등록 · 연차료 확인'] },
  law: { label: '법무사', works: ['임원 변경 등기', '정관 변경 등기', '법인 설립 등기'] },
  etc: { label: '전문가', works: [] },
}
/** 소개한 대가를 받을 수 없다고 법 원문에서 확인한 일만 */
export const NO_FEE_LINE: Partial<Record<ExpertRole, string>> = {
  tax: '세무사를 소개한 대가를 받는 것은 법으로 막혀 있어요(세무사법 제2조의2).',
  labor: '노무사를 소개한 대가를 받는 것은 법으로 막혀 있어요(공인노무사법 제27조의2).',
}

/** 업무 이름 → 맡을 분. 모르면 null(사람이 고른다) */
export function roleOfWork(label: string): ExpertRole | null {
  const t = label.replace(/\s/g, '')
  if (/특허|상표|디자인권|디자인출원|실용신안|지식재산|선행기술/.test(t)) return 'patent'
  // '통합고용세액공제 경정청구' 는 고용이 들어도 세무사 일이다
  if (/세액|경정|세무/.test(t)) return 'tax'
  if (/고용|장려금|노무|근로계약|취업규칙|급여|4대보험|육아휴직/.test(t)) return 'labor'
  if (/등기|정관|법인설립|법인전환|임원변경|목적추가|목적사항|증자|감자/.test(t)) return 'law'
  if (/세금|세액|경정|절세|감면|기장|결산|신고|부가세|법인세|소득세|가지급금|상속|증여/.test(t)) return 'tax'
  return null
}

const TITLE = '(?:공인\\s*)?(?:세무사|노무사|회계사|변리사|법무사|변호사|행정사|전문가)'
const TITLE_HEAD = new RegExp(`^${TITLE}\\s*(?:님)?\\s+(?=\\S)`)
const TITLE_TAIL = new RegExp(`\\s*(?:${TITLE})?\\s*(?:님|씨)?$`)
/** '김정훈 변리사' · '변리사 김정훈' · '김정훈 변리사님 (특허법인 가온)' → '김정훈' · 회계사는 부르는 말이 달라 남긴다 (사무소 이름은 그대로) */
export function bareExpert(name: string): string {
  const all = name.replace(/\s+/g, ' ').trim()
  const t = all.replace(/\s*\([^)]*\)\s*/g, ' ').trim() || all
  const core = t.replace(TITLE_HEAD, '').replace(TITLE_TAIL, '').trim()
  return /회계사/.test(t) ? `${core} 회계사`.trim() : core
}
const OFFICE = /(?:사무소|사무실|법인|그룹|센터|회계|세무|노무|특허|법률|\(주\)|㈜|주식회사)$|^(?:세무|회계|노무|특허|법무|법률)\s*(?:법인|사무소)\s/
/** 부르는 말 — '김정훈 변리사님' · 사무소면 '가온특허법인' · 이름을 모르면 '변리사님' */
export function expertCall(h: Pick<HandedWork, 'role' | 'name'>): string {
  const name = bareExpert(h.name)
  const title = EXPERTS[h.role].label
  if (!name) return h.role === 'etc' ? '전문가' : `${title}님`
  if (OFFICE.test(name)) return name
  if (/회계사$/.test(name)) return `${name}님`
  return h.role === 'etc' ? `${name}님` : `${name} ${title}님`
}

/** '김정훈 변리사님께' · '가온특허법인에' */
export const expertTo = (h: Pick<HandedWork, 'role' | 'name'>): string => `${expertCall(h)}${OFFICE.test(bareExpert(h.name)) ? '에' : '께'}`

/* ------------------------------------------------------------------ */
/* 전에 맡긴 분                                                           */
/* ------------------------------------------------------------------ */

export interface Expert {
  role: ExpertRole
  name: string
  phone: string
  /** 몇 번 맡겼나 */
  times: number
  last: string
}
const ROLE_CELL: readonly (readonly [RegExp, ExpertRole])[] = [
  [/세무|회계|기장/, 'tax'],
  [/노무/, 'labor'],
  [/변리|특허/, 'patent'],
  [/법무/, 'law'],
]
const PHONE = /0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/

const NOT_PERSON = /^(?:없음|모름|미정|직접|본인|자체|확인|문의|상담|대표|사장|경리|담당|예정|동일|상동|해당)|(?:없음|확인|예정|직접)$/
/**
 * 회사 정보 칸에 적힌 글에서 맡은 분의 이름만 — '이영희 세무사 010-… (월 기장료 22만원)' → '이영희' · '가온세무회계' 그대로.
 * 이름이라고 또렷이 읽히지 않으면 비운다('건당 30만원 · 없음 · 영업자 박철수 소개 · 메일 주소' 를 사람으로 부르지 않게).
 */
export function expertIn(value: string): string {
  const t = value.replace(PHONE, ' ').replace(/[()[\]/,·|]+/g, ' ').replace(/\s+/g, ' ').trim()
  const titled = new RegExp(`(?<![가-힣])([가-힣]{2,4})\\s*${TITLE}|(?<![가-힣])${TITLE}\\s*(?:님)?\\s+([가-힣]{2,4})(?![가-힣])`).exec(t)
  const person = titled?.[1] ?? titled?.[2] ?? ''
  if (person && !NOT_PERSON.test(person) && !/^(?:담당|기장|우리|저희|공인)$/.test(person)) return /회계사/.test(titled?.[0] ?? '') ? `${person} 회계사` : person
  const office = /(?:세무|회계|노무|특허|법무|법률)법인\s*[가-힣A-Za-z]{2,10}|[가-힣A-Za-z]{1,10}\s?(?:(?:세무|회계|노무|특허|법무|법률)법인|세무회계(?:사무소)?|(?:세무사|회계사|노무사|변리사|법무사|세무|노무|특허|법률)\s?사무소)/.exec(t)
  if (office) return office[0].trim()
  return /^[가-힣]{2,4}님?$/.test(t) && !NOT_PERSON.test(t) ? t.replace(/님$/, '') : ''
}

/** 전에 일을 맡긴 분 — 모든 업체의 기록에서(주소록을 따로 만들지 않는다). 이 업체 회사 정보에 적어 둔 '담당 세무사' 가 맨 앞 */
export function expertsOf(records: readonly ClientOpsRecord[], record: ClientOpsRecord | null, role?: ExpertRole): Expert[] {
  const by = new Map<string, Expert>()
  const put = (r: ExpertRole, raw: string, phone: string, last: string, times: number) => {
    const name = bareExpert(raw)
    if (!name || (role && r !== role)) return
    const key = `${r}|${name.replace(/\s/g, '')}`
    const cur = by.get(key)
    if (!cur) by.set(key, { role: r, name, phone, times, last })
    else {
      cur.times += times
      if (phone && (!cur.phone || last > cur.last)) cur.phone = phone
      if (last > cur.last) cur.last = last
    }
  }
  for (const r of records) for (const h of r.handed ?? []) put(h.role, h.name, h.phone ?? '', h.on, 1)
  const mine: Expert[] = []
  for (const f of record?.customFields ?? []) {
    const hit = /세무사|회계사|노무사|변리사|법무사|담당\s*(?:세무|회계|노무)|기장/.test(f.label) && !/수수료|기장료|비용|금액|비번|비밀|아이디|여부|메모/.test(f.label) ? ROLE_CELL.find(([re]) => re.test(f.label)) : undefined
    const phone = PHONE.exec(f.value)?.[0] ?? ''
    const name = expertIn(f.value)
    if (!hit || !name || (role && hit[1] !== role)) continue
    const key = `${hit[1]}|${name.replace(/\s/g, '')}`
    const known = by.get(key)
    by.delete(key)
    mine.push(known ? { ...known, phone: known.phone || phone } : { role: hit[1], name, phone, times: 0, last: '' })
  }
  return [...mine, ...[...by.values()].sort((a, b) => b.last.localeCompare(a.last) || b.times - a.times)]
}

/* ------------------------------------------------------------------ */
/* 고치기                                                                */
/* ------------------------------------------------------------------ */

const put = (record: ClientOpsRecord, list: HandedWork[]): ClientOpsRecord => ({ ...record, handed: cutHanded(list) })
const edit = (record: ClientOpsRecord, id: string, fn: (h: HandedWork) => HandedWork): ClientOpsRecord => {
  const cur = (record.handed ?? []).find((h) => h.id === id)
  if (!cur) return record
  const next = fn(cur)
  return next === cur ? record : put(record, (record.handed ?? []).map((h) => (h.id === id ? next : h)))
}

export interface HandedInput {
  id: string
  role: ExpertRole
  name: string
  phone: string
  what: string
  workKey?: ServiceKey
  on: string
  due: string
  /** 회사 정보를 전해도 된다고 하셨나 */
  ok: boolean
}

/** 넘긴 일 적기 · 고치기. 같은 id 면 그 줄을 고친다(두 번 눌러도 한 줄) */
export function withHanded(record: ClientOpsRecord, input: HandedInput, today: string, at: string): ClientOpsRecord {
  const what = scrubSecrets(input.what.replace(/\s+/g, ' ').trim()).slice(0, 60)
  const name = bareExpert(input.name).slice(0, 40)
  if (!what || !DAY.test(input.on)) return record
  const cur = (record.handed ?? []).find((h) => h.id === input.id)
  const next: HandedWork = {
    ...(cur ?? { id: input.id, status: 'open' as const, at }),
    role: input.role,
    name,
    what,
    on: input.on > today ? today : input.on,
    updatedAt: at,
  }
  const phone = input.phone.trim().slice(0, 30)
  if (phone) next.phone = phone
  else delete next.phone
  if (input.workKey) next.workKey = input.workKey
  else delete next.workKey
  if (DAY.test(input.due)) next.due = input.due
  else delete next.due
  // 처음부터 회사 정보를 드린 일이면 넘긴 날이 곧 그날이다 · 물어보기만 한 일에 회사 정보를 넣어 보내면 오늘
  if (input.ok) next.okOn = cur ? (cur.okOn ?? today) : next.on
  else delete next.okOn
  if (cur && JSON.stringify({ ...cur, updatedAt: '' }) === JSON.stringify({ ...next, updatedAt: '' })) return record
  const list = put(record, cur ? (record.handed ?? []).map((h) => (h.id === cur.id ? next : h)) : [next, ...(record.handed ?? [])])
  // 하는 순서의 다음 걸음이 '변리사에게 전달하기' 였으면 그 걸음도 끝난 것이다(회사 정보를 넣어 넘겼을 때만 — 물어본 것은 아직 넘긴 것이 아니다)
  const steps = next.okOn && !cur?.okOn && next.workKey ? serviceStateOf(list.services, next.workKey).steps : undefined
  const step = steps?.find((s) => !s.doneOn)
  const saved = step && next.workKey && /세무사|노무사|변리사|법무사|전문가/.test(step.text) && /전달|맡기|넘기|부탁|의뢰/.test(step.text) ? withStepDone(list, next.workKey, step.id, today, serviceMeta(next.workKey).label) : list
  return cur ? saved : withActivity(saved, 'service_status', `${what} · ${expertTo(next)} 넘김`, next.workKey ?? null, at)
}

/** 들은 소식 — 같은 날 같은 글은 한 줄 */
export function withHandedNews(record: ClientOpsRecord, id: string, text: string, today: string, at: string, due?: string): ClientOpsRecord {
  const say = scrubSecrets(text.replace(/\s+/g, ' ').trim()).slice(0, 300)
  return edit(record, id, (h) => {
    const same = (h.news ?? []).some((n) => n.on === today && n.text === say)
    const moved = due !== undefined && due !== (h.due ?? '') && (due === '' || DAY.test(due))
    if ((!say || same) && !moved) return h
    const next: HandedWork = { ...h, updatedAt: at }
    if (say && !same) next.news = [{ id: at, on: today, text: say, ...(moved && due ? { due } : {}) }, ...(h.news ?? [])].slice(0, HANDED_NEWS_MAX)
    if (moved) {
      if (due) next.due = due
      else delete next.due
    }
    return next
  })
}

/** 어디까지 됐는지 여쭌 날 */
export const withHandedAsked = (record: ClientOpsRecord, id: string, today: string, at: string): ClientOpsRecord =>
  edit(record, id, (h) => (h.status !== 'open' || h.asked?.includes(today) ? h : { ...h, asked: [...(h.asked ?? []), today].slice(-HANDED_NEWS_MAX), updatedAt: at }))

/** 대표님이 회사 정보를 전해도 된다고 하셨다 */
export const withHandedOk = (record: ClientOpsRecord, id: string, today: string, at: string): ClientOpsRecord => edit(record, id, (h) => (h.okOn ? h : { ...h, okOn: today, updatedAt: at }))

/** 끝났다 · 안 하기로 했다 · 다시 연다 */
export function withHandedStatus(record: ClientOpsRecord, id: string, status: HandedWork['status'], today: string, at: string): ClientOpsRecord {
  const cur = (record.handed ?? []).find((h) => h.id === id)
  if (!cur || cur.status === status) return record
  const { doneOn: _, ...rest } = cur
  const next: HandedWork = { ...rest, status, ...(status === 'done' ? { doneOn: today } : {}), updatedAt: at }
  const saved = put(record, (record.handed ?? []).map((h) => (h.id === id ? next : h)))
  return status === 'done' ? withActivity(saved, 'service_status', `${cur.what} · ${expertTo(cur)} 넘긴 일 끝남`, cur.workKey ?? null, at) : saved
}

/* ------------------------------------------------------------------ */
/* 읽기                                                                  */
/* ------------------------------------------------------------------ */

export const openHanded = (record: Pick<ClientOpsRecord, 'handed'>): HandedWork[] => (record.handed ?? []).filter((h) => h.status === 'open')
/** 그 업무에 넘긴 일 가운데 아직 기다리는 것 */
export const handedFor = (record: Pick<ClientOpsRecord, 'handed'>, key: ServiceKey): HandedWork[] => openHanded(record).filter((h) => h.workKey === key)

/** 회사 정보를 넣어 맡긴 날 — 먼저 이름을 가리고 물어본 일이면 그 뒤에 보낸 날 */
export const givenOn = (h: HandedWork): string => (h.okOn && h.okOn > h.on ? h.okOn : h.on)
/** 마지막으로 이야기가 오간 날 — 넘긴 날 · 여쭌 날 · 들은 날 */
export const lastTouchOf = (h: HandedWork): string => [givenOn(h), h.asked?.at(-1) ?? '', h.news?.[0]?.on ?? ''].filter(Boolean).sort().at(-1) ?? h.on
/** 받기로 한 답이 왔나 — 그날(또는 이틀 전부터) 뒤에 들은 소식. 그 날짜를 잡은 소식은 답이 아니다 */
export const answeredDue = (h: HandedWork): boolean => !!h.due && (h.news ?? []).some((n) => n.due !== h.due && gap(n.on, h.due as string) <= 2)

/** 지금 여쭤볼 때인가 — 받기로 한 날이 지났거나(그 뒤 소식 없음) · 오래 소식이 없다 */
export function quietDays(h: HandedWork, today: string): { late: boolean; days: number } | null {
  if (h.status !== 'open') return null
  const last = lastTouchOf(h)
  const rest = gap(last, today)
  if (h.due && h.due < today && !answeredDue(h)) return rest >= 1 && (!h.asked?.length || (h.asked.at(-1) as string) < h.due || rest >= nudgeRest(HANDED_REST, h.due, h.asked.at(-1) as string, HANDED_CAP)) ? { late: true, days: gap(h.due, today) } : null
  // 앞으로 받기로 한 날이 있으면 그때까지 기다린다
  if (h.due && h.due >= today && !answeredDue(h)) return null
  return rest >= nudgeRest(HANDED_REST, givenOn(h), last, HANDED_CAP) ? { late: false, days: rest } : null
}

/** 한 줄 상태 — '1/2에 넘김 · 12일째 · 마지막 소식 1/5' */
export function handedState(h: HandedWork, today: string): string {
  if (h.status === 'done') return `${h.doneOn ? `${md(h.doneOn)}에 ` : ''}끝남`
  if (h.status === 'off') return '안 하기로 함'
  const from = givenOn(h)
  const days = gap(from, today)
  const did = h.okOn ? '넘김' : '여쭤봄'
  const news = h.news?.[0]
  return [
    days <= 0 ? `오늘 ${did}` : `${md(from)}에 ${did} · ${days + 1}일째`,
    h.due && !answeredDue(h) ? (h.due < today ? `${md(h.due)}까지 받기로 했는데 아직` : `${md(h.due)}까지 받기로`) : '',
    news ? `마지막 소식 ${md(news.on)}` : days > 0 && !(h.due && h.due < today) ? '아직 소식 없음' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export interface HandedAsk {
  id: string
  work: HandedWork
  title: string
  why: string
  text: string
}
/** 확인할 것 — 소식이 없는 일(급한 것 먼저 · 한 번에 몇을 물을지는 부르는 쪽이 이미 답한 것을 빼고 센다). 떠난 곳 · 보관한 곳은 묻지 않는다 */
export function handedAsks(record: ClientOpsRecord, today: string, sender = ''): HandedAsk[] {
  if (record.archivedAt || record.sales?.stage === 'lost') return []
  return openHanded(record)
    .map((h) => ({ h, q: quietDays(h, today) }))
    .filter((x): x is { h: HandedWork; q: { late: boolean; days: number } } => !!x.q)
    .sort((a, b) => Number(b.q.late) - Number(a.q.late) || b.q.days - a.q.days)
    .map(({ h, q }) => ({
      // 받기로 한 날을 새로 잡았으면 새 물음이다
      id: `handed:${h.id}@${lastTouchOf(h)}${q.late ? `/${h.due}` : ''}`,
      work: h,
      title: `${expertTo(h)} 넘긴 ${h.what} — 소식이 왔나요?`,
      why: q.late ? `${md(h.due as string)}까지 받기로 했는데 ${q.days}일 지났어요` : `${q.days}일째 오간 이야기가 없어요`,
      text: chaseText(record, h, sender),
    }))
}

/* ------------------------------------------------------------------ */
/* 글                                                                    */
/* ------------------------------------------------------------------ */

const hello = (who: string, me: string): string => `안녕하세요, ${who}.${me.trim() ? ` ${me.trim()}입니다.` : ''}`

/** 회사 이름을 가린 한 줄 — '경기 제조업 회사 (직원 10명대 · 창업 3~7년)' */
export function blindLine(record: ClientOpsRecord, today: string): string {
  const p = caseParts(record, today)
  const who = [p.region, p.industry].filter(Boolean).join(' ')
  const more = [p.size, p.age].filter(Boolean).join(' · ')
  return `${who ? `${who} 회사` : '제 고객사 한 곳'}${more ? ` (${more})` : ''}`
}

/** 받아 둔 서류 이름 가운데 밖으로 적어도 되는 것 — 신분증 · 인증서 · 신용자료는 저절로 켜지도 고르게 하지도 않는다 */
const docName = (label: string): string => label.replace(/\s*\(\d+\)$/, '').trim()

/** 이 회사를 알아볼 글자 — 회사 이름 · 대표 · 담당자 이름 */
const ownNames = (r: ClientOpsRecord): { company: string; people: string[] } => ({
  company: companyCore(r.companyName),
  people: [...new Set([personCore(r.representativeName), personCore(r.contactName)])].filter(Boolean),
})
const quote = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const CORP_MARK = '(?:\\(주\\)|㈜|주식회사|유한회사|\\(유\\)|농업회사법인)'

/**
 * 밖으로 나가는 글 한 칸 — 비밀번호 · 주민등록번호는 늘 빼고, 이름을 가린 글이면 회사 · 대표 · 담당자 이름과 번호 · 메일도 뺀다.
 * 사람이 적은 칸('한솔테크 특허 출원' · '김한솔 010-…')이 가렸다고 말한 글에 그대로 실리지 않게.
 */
export function outward(record: ClientOpsRecord, text: string, blind: boolean): string {
  let t = withoutMarks(scrubSecrets(text.replace(/\s+/g, ' ')))
  const { company, people } = ownNames(record)
  if (company.length >= 2) {
    const body = [...company].map(quote).join('\\s*')
    t = t.replace(new RegExp(`(?:${CORP_MARK}\\s*)?${company.length === 2 ? '(?<![가-힣A-Za-z])' : ''}${body}${company.length === 2 ? '(?![가-힣A-Za-z])' : ''}(?:\\s*${CORP_MARK})?(?:의(?=\\s))?`, 'gi'), ' ')
  }
  if (blind) {
    for (const p of people) t = t.replace(new RegExp(`(?<![가-힣])${quote(p)}${p.length === 2 ? '(?=\\s*(?:대표|사장|이사|실장|부장|과장|팀장|님|씨|$))' : ''}`, 'g'), ' ')
    t = t
      .replace(/[^\s@]+@[^\s@]+\.[A-Za-z]{2,}/g, ' ')
      .replace(/(?<!\d)\d{3}-\d{2}-\d{5}(?!\d)|(?<!\d)\d{6}-\d{7}(?!\d)|(?<!\d)\d{10}(?!\d)/g, ' ')
      .replace(new RegExp(PHONE.source, 'g'), ' ')
  }
  return t
    .replace(/\s{2,}/g, ' ')
    .replace(/\(\s*\)/g, '')
    .replace(/^[\s,·:—-]+|[\s,·:—-]+$/g, '')
    .trim()
}
/** 일 이름 — 내 메모('(영업자 20%)')는 떼고 · 회사 이름이 또 나오지 않게 */
const workName = (record: ClientOpsRecord, what: string, blind: boolean): string => outward(record, sayName(what), blind)
/** 가린 글에서 뺀 것이 있나 — 창이 알린다 */
export const hidden = (record: ClientOpsRecord, texts: readonly string[]): boolean => texts.some((t) => outward(record, t, true).replace(/\s/g, '') !== outward(record, t, false).replace(/\s/g, '') || outward(record, t, false).replace(/\s/g, '') !== t.replace(/\s/g, ''))

/** 이 업무에 쓸 서류 가운데 서류함에 있는 것 */
export function docsToGive(record: ClientOpsRecord, workKey: ServiceKey | undefined, today: string): string[] {
  const keys = workKey ? serviceMeta(workKey).requiredDocuments : []
  return keys.filter((k) => record.documents[k] && documentStatus(k, record.documents[k], today).usable).map((k) => docName(documentMeta(k).label)).filter(openDoc)
}
/** 그 밖에 서류함에 있는 서류 이름(고르라고) */
export function heldDocNames(record: ClientOpsRecord, today: string): string[] {
  const out: string[] = []
  for (const meta of allDocumentMetas(record)) {
    const st = record.documents[meta.key]
    if (!st || !documentStatus(meta.key, st, today).usable) continue
    const name = docName(meta.label)
    if (!name || out.includes(name) || (isCustomDocumentKey(meta.key) ? !openDoc(name) : CLOSED_DOC.test(name))) continue
    out.push(name)
  }
  return out
}

export interface GiveParts {
  /** 회사 이름을 넣나(대표님이 전해도 된다고 하신 뒤) */
  named: boolean
  /** 대표님 이름 · 연락처 */
  contact: boolean
  /** 사업자등록번호 */
  bizNo: boolean
  docs: readonly string[]
  /** 덧붙일 말 */
  note: string
}

/** 전문가께 드릴 글 — 이름을 가린 첫 문의 · 회사 정보를 넣은 부탁 */
export function giveText(record: ClientOpsRecord, h: Pick<HandedWork, 'role' | 'name' | 'what' | 'due'>, parts: GiveParts, today: string, sender: string): string {
  const note = outward(record, parts.note, !parts.named)
  const what = workName(record, h.what, !parts.named)
  if (!parts.named)
    return [
      hello(expertCall(h), sender),
      what ? `${josa(what, '을/를')} 맡아 주실 수 있는지 여쭙니다.` : '맡아 주실 수 있는 일인지 여쭙니다.',
      '',
      `· 회사: ${blindLine(record, today)}`,
      ...(note ? [`· ${note}`] : []),
      '',
      '가능하시면 걸리는 기간과 비용, 필요한 자료를 알려 주세요. 대표님께 말씀드린 뒤 회사 정보를 보내 드리겠습니다.',
    ].join('\n')
  const rep = record.representativeName.trim() || record.contactName.trim()
  const phone = record.contactPhone.trim()
  return [
    hello(expertCall(h), sender),
    `${record.companyName.trim()} ${what ? josa(what, '을/를') : '일을'} 부탁드립니다.`,
    '',
    `· 회사: ${blindLine(record, today).replace(/^제 고객사 한 곳/, '').trim() ? `${record.companyName.trim()} — ${blindLine(record, today).replace(' 회사', '')}` : record.companyName.trim()}`,
    ...(parts.bizNo && record.businessNumber.trim() ? [`· 사업자등록번호: ${record.businessNumber.trim()}`] : []),
    ...(parts.contact && (rep || phone) ? [`· 대표님: ${[rep, phone].filter(Boolean).join(' · ')}`] : []),
    ...(parts.docs.length ? [`· 같이 보내 드리는 서류: ${parts.docs.join(', ')}`] : []),
    ...(h.due ? [`· 답을 기다리는 날: ${Number(h.due.slice(5, 7))}월 ${Number(h.due.slice(8, 10))}일`] : []),
    ...(note ? [`· ${note}`] : []),
    '',
    '회사 정보를 전해 드리는 것은 대표님께 말씀드렸습니다. 더 필요한 자료가 있으시면 알려 주세요. 언제쯤 어디까지 될지 알려 주시면 대표님께 전하겠습니다.',
  ].join('\n')
}

/** 대표님께 — 전해도 되는지 여쭙는 글. 누가 해야 하는 일이라고 단정하지 않는다 */
export function okText(record: ClientOpsRecord, h: Pick<HandedWork, 'role' | 'name' | 'what'>, sender: string): string {
  return [
    hello(customerWho(record), sender),
    `${josa(outward(record, publicName(h.what), false) || '맡겨 주신 일', '은/는')} ${josa(expertCall(h), '과/와')} 함께 진행하려고 합니다.`,
    '회사 이름 · 연락처와 필요한 서류를 전해 드려도 괜찮으실까요? 맡기실지와 비용은 직접 이야기 나누고 정하시면 됩니다.',
  ].join('\n')
}

/** 어디까지 됐는지 여쭙는 글 — 이름을 가리고 물어본 것이면 회사 이름을 적지 않는다 */
export function chaseText(record: ClientOpsRecord, h: HandedWork, sender: string): string {
  const from = givenOn(h)
  const day = `${Number(from.slice(5, 7))}월 ${Number(from.slice(8, 10))}일`
  const what = workName(record, h.what, !h.okOn)
  return [
    hello(expertCall(h), sender),
    h.okOn ? `${day}에 부탁드린 ${[record.companyName.trim(), what].filter(Boolean).join(' ')} 건으로 연락드립니다.` : `${day}에 여쭤본 ${what ? `${what} 건` : '일'}으로 연락드립니다.`,
    h.okOn ? '지금 어디까지 진행됐는지, 더 필요한 자료가 있는지 알려 주시면 대표님께 전하겠습니다.' : '맡아 주실 수 있는지 살펴보셨을까요?',
  ].join('\n')
}

/** 여러 업체 — 아직 기다리는 일(말로 물을 때) */
export function handedList(records: readonly ClientOpsRecord[], role: ExpertRole | null, today: string): { record: ClientOpsRecord; work: HandedWork; quiet: boolean }[] {
  return records
    .filter((r) => !r.archivedAt && r.sales?.stage !== 'lost')
    .flatMap((record) => openHanded(record).filter((h) => !role || h.role === role).map((work) => ({ record, work, quiet: !!quietDays(work, today) })))
    .sort((a, b) => Number(b.quiet) - Number(a.quiet) || a.work.on.localeCompare(b.work.on))
}
