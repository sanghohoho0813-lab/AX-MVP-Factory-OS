/**
 * D-1121 가는 김에 들를 곳 — 미팅 가는 날, 같은 시 · 군 · 구에 있는 내 고객 가운데 '들를 까닭' 이 있는 곳.
 *
 * 청주까지 가면서 같은 구에 있는 다른 고객을 떠올리지 못하고, 다음 주에 그 길을 다시 갔다. 누가 어디에 있는지는 업체 기록에 이미 있다.
 *  - 까닭이 기록에 있는 곳만(부탁한 서류가 안 옴 · 가까운 날 그쪽 방문이 따로 잡힘 · 드린 자료의 반응 확인 · 재계약 · 1주년 · 안부 · 뵌 지 석 달 · 다시 연락할 때).
 *    주소만 같다고 내밀지 않는다. 까닭은 그 화면들이 쓰는 함수의 값 그대로다(새로 판단하지 않는다).
 *  - 거리 · 걸리는 시간은 모른다 — '같은 구 · 같은 시' 까지만 말한다(지도에 주소를 보내지 않는다).
 *  - 그쪽 고객에게 보내는 글에 오늘 만나는 다른 고객의 이름을 쓰지 않는다('흥덕구에 갈 일이 있어').
 * 순수 함수만. 규칙 글이다(AI 아님).
 */
import type { JournalEntry } from '../types/bridge'
import type { ClientOpsRecord } from '../types/clientOps'
import { contractStageOf } from '../types/clientOps'
import { goKindOf } from './apptKind'
import { careItemFor } from './clientCare'
import { customerWho } from './customerWho'
import { openRequests, requestProgress } from './docRequests'
import { lastMetOn, metOf } from './metDays'
import { openDoc } from './openDoc'
import { AGAIN_STALE_DAYS, journalTouch, recontactOf } from './recontact'
import { waitingUploads } from './uploadWaiting'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const md = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/* ------------------------------------------------------------------ */
/* 주소 → 시 · 군 · 구                                                    */
/* ------------------------------------------------------------------ */

const WIDE: ReadonlyArray<readonly [RegExp, string, /* 광역시 · 특별시 */ boolean]> = [
  [/^서울(?:특별시|시)?$/, '서울', true],
  [/^부산(?:광역시|시)?$/, '부산', true],
  [/^대구(?:광역시|시)?$/, '대구', true],
  [/^인천(?:광역시|시)?$/, '인천', true],
  [/^광주광역시$|^광주$/, '광주', true],
  [/^대전(?:광역시|시)?$/, '대전', true],
  [/^울산(?:광역시|시)?$/, '울산', true],
  [/^세종(?:특별자치시|시)?$/, '세종', true],
  [/^경기(?:도)?$/, '경기', false],
  [/^강원(?:특별자치도|도)?$/, '강원', false],
  [/^충(?:청)?북(?:도)?$/, '충북', false],
  [/^충(?:청)?남(?:도)?$/, '충남', false],
  [/^전(?:라)?북(?:특별자치도|도)?$/, '전북', false],
  [/^전(?:라)?남(?:도)?$/, '전남', false],
  [/^경(?:상)?북(?:도)?$/, '경북', false],
  [/^경(?:상)?남(?:도)?$/, '경남', false],
  [/^제주(?:특별자치도|도)?$/, '제주', false],
]

export interface Area {
  /** 시 · 도 — 적혀 있지 않으면 '' */
  wide: string
  /** 시 · 군(광역시 · 특별시는 그 이름) — '청주' · '진천' */
  city: string
  /** 구 · 광역시 안의 군 — 없으면 '' */
  gu: string
}

/** 이름만으로는 어느 시 · 도인지 알 수 없는 곳 */
const TWINS = /^(?:광주|고성)$/

/** 주소에서 시 · 군 · 구까지 — 못 읽으면 null(가게 이름 · 역 이름은 주소가 아니다) */
export function areaOf(address: string): Area | null {
  const t = address.replace(/\([^)]*\)?/g, ' ').replace(/^\s*\[?\d{5}\]?\s+/, '').replace(/[,·]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return null
  const parts = t.split(' ')
  const wideOf = (w: string) => WIDE.find(([re]) => re.test(w))
  let i = 0
  let wide = ''
  let metro = false
  // '경기 광주시' 의 '광주시' 는 경기도의 시다 — 맨 앞의 '광주시' 만은 어느 쪽인지 모른다
  const head = wideOf(parts[0])
  if (head) {
    wide = head[1]
    metro = head[2]
    i = 1
  }
  if (metro) {
    const gu = parts[i] ?? ''
    if (wide === '세종') return { wide, city: wide, gu: '' }
    return /^[가-힣]{1,4}[구군]$/.test(gu) ? { wide, city: wide, gu } : { wide, city: wide, gu: '' }
  }
  const at = parts[i] ?? ''
  const m = /^([가-힣]{1,4})(시|군)$/.exec(at) ?? (wide && /^[가-힣]{2,3}$/.test(at) && !/(?:구|동|읍|면|리|로|길)$/.test(at) ? [at, at, '시'] : null)
  if (!m) return null
  const city = m[1]
  if (!wide && TWINS.test(city)) return null
  const gu = parts[i + 1] ?? ''
  return { wide, city, gu: m[2] === '시' && /^[가-힣]{1,4}구$/.test(gu) ? gu : '' }
}

/** 2 = 같은 구(또는 구가 없는 시 · 같은 군) · 1 = 같은 시의 다른 구(구를 모르는 곳도) · 0 = 다른 곳 */
export function nearLevel(a: Area | null, b: Area | null): 0 | 1 | 2 {
  if (!a || !b || a.city !== b.city) return 0
  if (a.wide && b.wide && a.wide !== b.wide) return 0
  return a.gu === b.gu ? 2 : 1
}

/** '청주 흥덕구' · '진천' · '서울 강남구' */
export const areaLabel = (a: Area): string => [a.city, a.gu].filter(Boolean).join(' ')

/* ------------------------------------------------------------------ */
/* 들를 까닭                                                              */
/* ------------------------------------------------------------------ */

export type NearWhy = 'docs' | 'soon' | 'reply' | 'care' | 'again' | 'unmet'
const ORDER: readonly NearWhy[] = ['docs', 'soon', 'reply', 'care', 'again', 'unmet']
/** 가까운 날 그쪽 방문이 따로 잡혀 있다 — 앞뒤 며칠까지 묶어 볼까 */
export const NEAR_SOON_DAYS = 14
/** 계약 고객을 뵌 지 며칠이 지났으면 들를 만한가(석 달) */
export const NEAR_UNMET_DAYS = 90

export interface NearStop {
  record: ClientOpsRecord
  area: Area
  level: 1 | 2
  /** 들를 까닭 — 급한 것 먼저 · 둘까지 */
  whys: { why: NearWhy; text: string }[]
  /** 안 온 서류 이름(고객 글에 쓸 수 있는 것만) */
  docs: string[]
  /** why = soon — 이미 잡힌 방문 날 */
  soonOn: string
}

/** 부탁한 지 며칠이 지나야 '안 온 서류' 라고 하나(주시기로 한 날이 있으면 그날) */
const DOCS_WAIT = 3
/** 안 온 서류 — 아직 주시기로 한 날 전이거나 방금 부탁한 것 · 올려 주신 것을 확인 전이면 빼고 */
function lateDocs(record: ClientOpsRecord, day: string, today: string): string[] {
  if (waitingUploads(record.id) > 0) return []
  const late = openRequests(record)
    .map((q) => requestProgress(record, q, today))
    .filter((p) => (p.due ? p.due <= day : p.waitingDays + gap(today, day) >= DOCS_WAIT))
  return [...new Set(late.flatMap((p) => p.pending.map((x) => x.item.label)))]
}

/** 이 업체에 들를 까닭(없으면 빈 목록). entries 가 null 이면 업무 일기를 못 읽은 것 — 그것을 봐야 아는 까닭은 말하지 않는다 */
export function nearWhys(record: ClientOpsRecord, day: string, today: string, entries: readonly JournalEntry[] | null): NearStop['whys'] {
  const out: NearStop['whys'] = []
  const pending = lateDocs(record, day, today)
  if (pending.length) out.push({ why: 'docs', text: `안 온 서류 ${pending.length} — ${pending.slice(0, 2).join(' · ')}${pending.length > 2 ? ' 외' : ''}` })
  const due = DAY.test(record.nextActionDueDate) ? record.nextActionDueDate : ''
  const visit = !!due && goKindOf(record.nextAction) === 'visit'
  if (visit && due >= today && due !== day && Math.abs(gap(day, due)) <= NEAR_SOON_DAYS) out.push({ why: 'soon', text: `${md(due)} 방문이 따로 잡혀 있어요 — 같은 날로 묶을까요?` })
  const pre = contractStageOf(record.status) === 'pre'
  if (entries) {
    const mine = entries.filter((e) => e.clientId === record.id)
    const ask = mine.find((e) => e.entryType === 'follow_up' && !e.completed && /^pitch:(?:follow|grants|offer)$/.test(e.serviceKey ?? '') && (e.dueDate ?? '') !== '' && (e.dueDate as string) <= day)
    if (ask) out.push({ why: 'reply', text: '드린 자료의 반응을 아직 못 들었어요' })
    const touch = journalTouch(mine, today).get(record.id)
    if (!pre) {
      const care = careItemFor(record, today, touch)
      if (care) out.push({ why: 'care', text: care.text })
      const met = lastMetOn(record, today, mine.map(metOf).filter((m): m is { on: string; name: string } => !!m))
      if (!care && met && gap(met, day) >= NEAR_UNMET_DAYS && !visit) out.push({ why: 'unmet', text: `마지막으로 뵌 지 ${gap(met, day)}일` })
    } else {
      const again = recontactOf(record, today, '', touch)
      if (again && again.why !== 'never' && again.why !== 'lost' && (again.why === 'planned' || again.why === 'late' || again.days <= AGAIN_STALE_DAYS)) out.push({ why: 'again', text: again.title })
    }
  }
  return out.sort((a, b) => ORDER.indexOf(a.why) - ORDER.indexOf(b.why))
}

export interface NearList {
  /** 같은 구 · 같은 군 */
  here: NearStop[]
  /** 같은 시의 다른 구 */
  around: NearStop[]
  /** 주소가 없거나 시 · 군 · 구를 못 읽어 못 본 곳(보관 · 떠난 곳 빼고) */
  blind: number
}

/**
 * 그날(day) 그곳(area)에 가는 김에 들를 곳. skip = 지금 가는 그 업체.
 * 보관 · 이탈한 곳은 없다 · 같은 날 이미 뵙기로 한 곳도 없다(그 약속이 있으니).
 */
export function nearStops(records: readonly ClientOpsRecord[], area: Area | null, day: string, today: string, entries: readonly JournalEntry[] | null, skip: readonly string[] = []): NearList {
  const out: NearList = { here: [], around: [], blind: 0 }
  if (!area || !DAY.test(day)) return out
  for (const r of records) {
    if (r.archivedAt || skip.includes(r.id) || r.sales?.stage === 'lost') continue
    if (r.nextActionDueDate === day && goKindOf(r.nextAction) === 'visit') continue
    const mine = areaOf(r.businessAddress)
    if (!mine) {
      out.blind += 1
      continue
    }
    const level = nearLevel(area, mine)
    if (!level) continue
    const whys = nearWhys(r, day, today, entries)
    if (!whys.length) continue
    const docs = lateDocs(r, day, today).filter(openDoc)
    const stop: NearStop = { record: r, area: mine, level, whys: whys.slice(0, 2), docs, soonOn: whys.some((w) => w.why === 'soon') ? r.nextActionDueDate : '' }
    ;(level === 2 ? out.here : out.around).push(stop)
  }
  const by = (a: NearStop, b: NearStop) => ORDER.indexOf(a.whys[0].why) - ORDER.indexOf(b.whys[0].why) || a.record.companyName.localeCompare(b.record.companyName, 'ko')
  out.here.sort(by)
  out.around.sort(by)
  return out
}

/* ------------------------------------------------------------------ */
/* 여쭤볼 글                                                              */
/* ------------------------------------------------------------------ */

const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const sayDay = (d: string, today: string): string => {
  const n = gap(today, d)
  const w = WEEK[new Date(`${d}T00:00:00Z`).getUTCDay()]
  return `${n === 0 ? '오늘' : n === 1 ? '내일' : `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`}(${w})`
}

/** '그날 그쪽에 갈 일이 있어 잠깐 들러도 될까요' — 다른 고객 이름 · 내부 까닭 · 금액 0 */
export function nearText(stop: NearStop, area: Area, day: string, today: string, sender: string): string {
  const who = customerWho(stop.record)
  const where = areaLabel(area)
  const lines = [`안녕하세요, ${who}.${sender ? ` ${sender}입니다.` : ''}`, `${sayDay(day, today)}에 ${where}에 갈 일이 있어, 괜찮으시면 잠깐 들러 인사드리고 싶습니다.`]
  if (stop.soonOn) lines.push(`${sayDay(stop.soonOn, today)}에 뵙기로 한 것을 그날로 ${stop.soonOn > day ? '당겨도' : '옮겨도'} 괜찮으실지요?`)
  if (stop.docs.length) lines.push(`부탁드린 ${stop.docs.slice(0, 3).join(' · ')}${stop.docs.length > 3 ? ' 등' : ''}도 그때 주시면 제가 받아 가겠습니다.`)
  lines.push(stop.soonOn ? '편하신 시간을 알려 주시면 맞추겠습니다.' : '편하신 시간이 있으시면 알려 주세요. 어려우시면 편하게 말씀해 주셔도 됩니다.')
  return lines.join('\n')
}

/** 다음 약속 칸에 바로 적을 수 있나 — 비었거나 지난 것일 때만(적어 둔 다음 할 일은 덮지 않는다) */
export const nearSlotFree = (r: Pick<ClientOpsRecord, 'nextAction' | 'nextActionDueDate'>, today: string): boolean => !r.nextAction.trim() || (DAY.test(r.nextActionDueDate) && r.nextActionDueDate < today && goKindOf(r.nextAction) !== 'visit')
/** 적을 글 — 시각은 답을 듣고 정한다 */
export const NEAR_NEXT = '방문 · 시간 확인 중'
