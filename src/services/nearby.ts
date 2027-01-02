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
import { TIME_LATER } from './clientOpsNextAction'
import { careItemFor } from './clientCare'
import { customerWho } from './customerWho'
import { openRequests, requestProgress } from './docRequests'
import { lastMetOn, metOf } from './metDays'
import { openDoc } from './openDoc'
import { AGAIN_STALE_DAYS, journalTouch, recontactOf } from './recontact'
import { waitingUploads } from './uploadWaiting'
import { placeOf } from './goOut'
import { areaLabel, hasGu, isRegionWord, readArea, type Area } from './regions'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const md = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/* ------------------------------------------------------------------ */
/* 주소 → 시 · 군 · 구                                                    */
/* ------------------------------------------------------------------ */

export { areaLabel, type Area } from './regions'

/** '28644, · 우)28644 · (우)28644 · [28644] · 본사: · 대한민국' 같은 앞머리 */
const LEADS: readonly RegExp[] = [/^(?:본사|본점|지점|주소|소재지|사업장)\s*(?:[:：]\s*|\s+)/, /^[[(]?우(?:편번호)?[\])]?\s*[:.)]?\s*(?=[[(]?\d{3})/, /^[[(]?(?:\d{5}|\d{3}-\d{3})[\])]?[\s,.]*/, /^(?:대한민국|한국)\s+/]
const WIDE_HEAD = '[가-힣]{2,4}(?:특별자치시|특별자치도|자치도|통합특별시|특별시|광역시)|(?:경기|강원|제주|충청[남북]|전라[남북]|경상[남북])도|서울시?|부산|대구|인천|대전|울산|경기|강원|충북|충남|전북|전남|경북|경남'
const GLUED_WIDE = new RegExp(`^(${WIDE_HEAD})([가-힣]{2,4}(?:시|군|구)(?:[가-힣]{1,4}구)?)$`)
/** 붙여 쓴 '서울특별시강남구 · 충청북도청주시흥덕구 · 경기광주시' 를 뗀다('부산진구' 는 구 이름이다) */
const unglue = (w: string): string[] => {
  const head = isRegionWord(w) ? null : GLUED_WIDE.exec(w)
  const rest = head ? [head[1], head[2]] : [w]
  const last = rest[rest.length - 1]
  const city = isRegionWord(last) ? null : /^([가-힣]{2,3}(?:특례)?시)([가-힣]{1,4}구)$/.exec(last)
  return city ? [...rest.slice(0, -1), city[1], city[2]] : rest
}

/** 주소에서 시 · 군 · 구까지 — 못 읽으면 null(가게 이름 · 역 이름은 주소가 아니다) */
export function areaOf(address: string): Area | null {
  let head = address.trim()
  for (const re of LEADS) head = head.replace(re, '')
  const t = head.replace(/\([^)]*\)?/g, ' ').replace(/[,·/]|(?<=[가-힣])-(?=[가-힣])/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return null
  const words = t.split(' ').flatMap((w, k) => (k < 2 ? unglue(w) : [w]))
  const hit = readArea(words)
  if (!hit || !hit.area.city) return null
  // '이천 쌀밥집 · 공주 떡볶이' 는 가게 이름일 수 있다 — 시 · 도도 '시 · 군 · 구' 글자도 없으면 바로 뒤가 읍 · 면 · 동 · 길일 때만
  const said = words.slice(0, hit.used)
  const plain = said.length === 1 && !/(?:시|군|구)$/.test(said[0])
  if (plain && !/(?:읍|면|동|리|로|길|가)\d*(?:-\d+)?$/.test(words[hit.used] ?? '')) return null
  return hit.area
}

/** 2 = 같은 구(또는 구가 없는 시 · 같은 군) · 1 = 같은 시의 다른 구(구를 모르는 곳도) · 같은 도(도만 말했을 때) · 0 = 다른 곳 */
export function nearLevel(a: Area | null, b: Area | null): 0 | 1 | 2 {
  if (!a || !b) return 0
  if (a.wide && b.wide && a.wide !== b.wide) return 0
  if (!a.city || !b.city) return (a.wide && a.wide === b.wide) || (a.gu && a.gu === b.gu) ? 1 : 0
  if (a.city !== b.city) return 0
  if (a.gu !== b.gu) return 1
  return a.gu || !hasGu(a.city) ? 2 : 1
}

/** 그 방문 약속이 가는 곳 — 만나는 곳을 적어 두었는데 주소로 못 읽으면 모른다(회사 주소로 짐작하지 않는다) */
export const visitArea = (r: ClientOpsRecord): Area | null => areaOf(placeOf(r).text)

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
/**
 * 아직 안 온 서류 — late 이미 늦은 것(오늘 기준) · that 가는 날까지 주시기로 한 것.
 * 그 사이에 주시기로 한 것은 말하지 않는다(벌써 늦은 것처럼 · 기한을 늦춰 드리는 것처럼 읽히지 않게) · 올려 주신 것을 확인 전이면 없음.
 */
function dueDocs(record: ClientOpsRecord, day: string, today: string): { late: string[]; that: string[] } {
  if (waitingUploads(record.id) > 0) return { late: [], that: [] }
  const all = openRequests(record).map((q) => requestProgress(record, q, today))
  const names = (list: typeof all): string[] => [...new Set(list.flatMap((p) => p.pending.map((x) => x.item.label)))]
  const late = names(all.filter((p) => (p.due ? p.due < today : p.waitingDays >= DOCS_WAIT)))
  return { late, that: names(all.filter((p) => p.due === day && day >= today)).filter((n) => !late.includes(n)) }
}
const listText = (names: readonly string[]): string => `${names.length} — ${names.slice(0, 2).join(' · ')}${names.length > 2 ? ' 외' : ''}`

/** 이 업체에 들를 까닭(없으면 빈 목록). area = 지금 가는 곳 · entries 가 null 이면 업무 일기를 못 읽은 것 — 그것을 봐야 아는 까닭은 말하지 않는다 */
export function nearWhys(record: ClientOpsRecord, day: string, today: string, entries: readonly JournalEntry[] | null, area: Area | null = null): NearStop['whys'] {
  const out: NearStop['whys'] = []
  const docs = dueDocs(record, day, today)
  if (docs.late.length) out.push({ why: 'docs', text: `안 온 서류 ${listText(docs.late)}` })
  else if (docs.that.length) out.push({ why: 'docs', text: `${day === today ? '오늘' : md(day)}까지 주시기로 한 서류 ${listText(docs.that)}` })
  const due = DAY.test(record.nextActionDueDate) ? record.nextActionDueDate : ''
  const visit = !!due && goKindOf(record.nextAction) === 'visit'
  // 뒤에 잡힌 방문을 당기는 것만(잡힌 약속을 미루자고 하지 않는다) · 다른 곳에서 만나기로 했거나 만나는 곳을 못 읽으면 묶자고 하지 않는다
  if (visit && (!area || nearLevel(area, visitArea(record)) > 0) && due > day && gap(day, due) <= NEAR_SOON_DAYS) out.push({ why: 'soon', text: `${md(due)} 방문이 따로 잡혀 있어요 — 같은 날로 묶을까요?` })
  const pre = contractStageOf(record.status) === 'pre'
  if (entries) {
    const mine = entries.filter((e) => e.clientId === record.id)
    const ask = mine.find((e) => e.entryType === 'follow_up' && !e.completed && /^pitch:(?:follow|grants|offer)$/.test(e.serviceKey ?? '') && (e.dueDate ?? '') !== '' && (e.dueDate as string) <= day)
    // 확인하기로 한 날이 아직이면 '못 들었다' 고 하지 않는다
    if (ask) out.push({ why: 'reply', text: (ask.dueDate as string) <= today ? '드린 자료의 반응을 아직 못 들었어요' : `${md(ask.dueDate as string)}에 드린 자료의 반응을 여쭐 때예요` })
    const touch = journalTouch(mine, today).get(record.id)
    if (!pre) {
      const care = careItemFor(record, today, touch)
      if (care) out.push({ why: 'care', text: care.text })
      const met = lastMetOn(record, today, mine.map(metOf).filter((m): m is { on: string; name: string } => !!m))
      // 안부에서 [다음에] 로 미뤄 둔 곳은 그때까지 쉰다
      const rest = (record.care?.snoozeUntil ?? '').slice(0, 10) > today
      if (!care && !rest && met && gap(met, day) >= NEAR_UNMET_DAYS && !visit) out.push({ why: 'unmet', text: `마지막으로 뵌 지 ${gap(met, day)}일` })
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
    // 그날 이미 만나거나 통화하기로 한 곳 — 다음 약속 · 업무 일기에 적은 방문
    if (r.nextActionDueDate === day && goKindOf(r.nextAction) !== 'task') continue
    if (entries?.some((e) => e.clientId === r.id && e.entryType === 'follow_up' && !e.completed && e.dueDate === day && goKindOf(e.content) !== 'task')) continue
    const mine = areaOf(r.businessAddress)
    if (!mine) {
      out.blind += 1
      continue
    }
    const level = nearLevel(area, mine)
    if (!level) continue
    const whys = nearWhys(r, day, today, entries, area)
    if (!whys.length) continue
    const due = dueDocs(r, day, today)
    const docs = [...due.late, ...due.that].filter(openDoc)
    const stop: NearStop = { record: r, area: mine, level, whys: whys.slice(0, 2), docs, soonOn: whys.some((w) => w.why === 'soon') ? r.nextActionDueDate : '' }
    ;(level === 2 ? out.here : out.around).push(stop)
  }
  const by = (a: NearStop, b: NearStop) => ORDER.indexOf(a.whys[0].why) - ORDER.indexOf(b.whys[0].why) || a.record.companyName.localeCompare(b.record.companyName, 'ko')
  out.here.sort(by)
  out.around.sort(by)
  return out
}

/** 그날(day) 방문 약속들이 가는 곳마다 — 같은 곳은 한 번 · 못 읽는 곳은 없음. 약속이 있는 업체는 들를 곳에서 뺀다 */
export function nearForDay(records: readonly ClientOpsRecord[], day: string, today: string, entries: readonly JournalEntry[] | null): { area: Area; from: ClientOpsRecord; list: NearList }[] {
  const meets = records.filter((r) => !r.archivedAt && r.nextActionDueDate === day && goKindOf(r.nextAction) === 'visit')
  const out: { area: Area; from: ClientOpsRecord; list: NearList }[] = []
  for (const from of meets) {
    const area = visitArea(from)
    if (!area || out.some((x) => areaLabel(x.area) === areaLabel(area))) continue
    out.push({ area, from, list: nearStops(records, area, day, today, entries, meets.map((m) => m.id)) })
  }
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
  if (stop.soonOn) lines.push(`${sayDay(stop.soonOn, today)}에 뵙기로 한 것을 그날로 당겨도 괜찮으실지요?`)
  if (stop.docs.length) lines.push(`부탁드린 ${stop.docs.slice(0, 3).join(' · ')}${stop.docs.length > 3 ? ' 등' : ''}도 그때 주시면 제가 받아 가겠습니다.`)
  lines.push(stop.soonOn ? '편하신 시간을 알려 주시면 맞추겠습니다.' : '편하신 시간이 있으시면 알려 주세요. 어려우시면 편하게 말씀해 주셔도 됩니다.')
  return lines.join('\n')
}

/** 다음 약속 칸에 바로 적을 수 있나 — 비었을 때만(날이 지났어도 아직 안 끝낸 일을 덮지 않는다) */
export const nearSlotFree = (r: Pick<ClientOpsRecord, 'nextAction'>): boolean => !r.nextAction.trim()
/** 적을 글 — 시각은 답을 듣고 정한다. 뒤쪽은 나만 보는 표시라 고객에게 가는 글에는 나가지 않는다(splitNextTime) */
export const NEAR_NEXT = `방문${TIME_LATER}`
