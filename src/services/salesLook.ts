/**
 * D-1118 영업 돌아보기 — 새로 온 분 가운데 몇 곳이 계약했고, 어디서 온 분이 계약했고, 어디서 · 왜 멈췄는지.
 *
 * 영업 보드는 '지금' 만 보여 준다. 석 달이 지나도 글을 보고 온 분이 계약까지 갔는지, 만나기 전에 끊기는지 제안 뒤에 끊기는지를 몰라 다음에 무엇을 고칠지 알 수 없었다.
 *  - 셈은 모두 업체 기록에 있는 것 — 단계를 옮긴 기록 · 미팅 기록 · 제안 · 계약 칸 · 남긴 까닭. 새로 적는 것은 까닭 하나뿐이다.
 *  - 기간은 '새로 온 날' 로 자른다 — 그때 온 분들이 지금 어디까지 갔는지(지난달 온 분이 이번 달에 계약하면 지난달에서 센다).
 *  - 처음부터 계약 고객으로 등록한 곳 · 쓰던 목록에서 옮겨 온 곳 · 다른 기록으로 모은 곳은 빼고 몇 곳인지 알린다(언제 처음 왔는지 모른다).
 *  - 비율보다 몇 곳인지로 말한다 — 몇 곳 안 될 때의 퍼센트는 오해를 부른다.
 * 규칙 셈이다(AI 아님) · 저장하는 것 0 · 내 화면에만.
 */
import type { JournalEntry } from '../types/bridge'
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { localDateOf } from '../lib/appClock'
import { LINK_SOURCE } from './marketing/mkPath'
import { MISS_CALL_LOG } from './missed'
import { OFFER_FOLLOW_KEY, offerSent } from './pitchState'
import { MOVED_IN_TEXT } from './clientOpsActivity'
import { moneyPlanOf } from './feeStatus'
import { offerOutOn, appliedFirst, journalTouchDays, talkDays } from './recontact'
import { freshStop, salesStageOf, stageReached } from './salesPipeline'
import { STOP_WHY, type StopWhy } from './stopWhy'

export type LookKey = 'q' | 'year' | 'all'
export const LOOK_PERIODS: readonly { key: LookKey; label: string; say: string }[] = [
  { key: 'q', label: '최근 석 달', say: '석 달 동안' },
  { key: 'year', label: '최근 1년', say: '1년 동안' },
  { key: 'all', label: '모두', say: '지금까지' },
]

export interface LookSource {
  name: string
  came: number
  signed: number
  amount: number
}
export type LookStop = 'before' | 'met' | 'offer'
export const STOP_AT: readonly { key: LookStop; label: string }[] = [
  { key: 'before', label: '만나기 전' },
  { key: 'met', label: '만난 뒤, 제안 전' },
  { key: 'offer', label: '제안한 뒤' },
]

export interface SalesLook {
  key: LookKey
  /** '석 달 동안' · '12월에' */
  say: string
  from: string
  /** 새로 온 곳 → 만난 곳 → 제안한 곳 → 계약한 곳 */
  came: number
  met: number
  offered: number
  signed: number
  amount: number
  /** 아직 이야기 중 · 보류 · 이탈(보관한 곳도) */
  going: number
  hold: number
  lost: number
  sources: LookSource[]
  stops: { key: LookStop; label: string; list: ClientOpsRecord[] }[]
  whys: { key: StopWhy | 'note'; label: string; list: ClientOpsRecord[] }[]
  /** 까닭을 안 적은 보류 · 이탈 — 최근에 멈춘 곳부터 */
  blank: ClientOpsRecord[]
  /** 상담 신청한 분께 첫 연락까지 — none 은 하루가 지나도록 연락한 기록이 없는 곳 */
  first: { n: number; sameDay: number; none: number; slow: { record: ClientOpsRecord; days: number } | null } | null
  /** 새로 온 날부터 계약까지(가운데 값) */
  days: number | null
  /** 빼고 센 곳 */
  skipped: number
  tip: { text: string; to: string; cta: string } | null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const dayOf = (v: string | null | undefined): string => (!v ? '' : DAY.test(v) ? v : localDateOf(v))
const between = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const GATHERED = / 기록으로 모으고 보관$/

/** 언제 처음 왔나 — 처음부터 계약 고객이거나 옮겨 온 곳 · 모은 곳이면 '' */
export function cameOn(r: ClientOpsRecord): string {
  const first = r.sales?.history[0]
  if (r.sales?.imported || r.activity.some((a) => a.text === MOVED_IN_TEXT || GATHERED.test(a.text))) return ''
  const signed = contractStageOf(r.status) !== 'pre'
  // 계약 전으로 등록했다가 계약으로 옮긴 기록이 있으면 새로 온 곳이다
  // 가장 먼저 남은 단계 기록이 '계약 전 →' 인 곳만(계약 고객을 잘못 눌러 계약 전으로 뒀다 되돌린 곳은 처음부터 계약 고객이다)
  const steps = r.activity.filter((a) => a.text.startsWith('계약 단계 · ')).sort((a, b) => a.at.localeCompare(b.at))
  const moved = !!steps[0]?.text.startsWith('계약 단계 · 계약 전 → ')
  if (!r.sales) return !signed || moved ? dayOf(r.createdAt) : ''
  // 영업 단계를 옮긴 기록이 없는 계약 고객 — 언제 처음 왔는지 모른다
  if (!first && signed && !moved) return ''
  if (first && first.from === null && first.to === 'contracted') return ''
  // 영업 칸이 나중에 생긴 곳(첫 기록이 '계약 완료에서')도 처음부터 계약 고객이다
  if (first?.from === 'contracted') return ''
  return dayOf(r.createdAt) || dayOf(first?.at)
}

/** 그 기간의 첫날 */
export function lookFrom(key: LookKey, today: string): string {
  if (key === 'all') return '0000-01-01'
  const [y, m, d] = today.split('-').map(Number)
  const back = key === 'q' ? 3 : 12
  const t = new Date(Date.UTC(y, m - 1 - back, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10)
}

const isSigned = (r: ClientOpsRecord): boolean => contractStageOf(r.status) !== 'pre'
/** 제안이 나갔나 — 지금 상태가 '보류' 여도 전에 견적을 드린 기록이 있거나, 2차 미팅(제안 이야기)을 한 기록이 있으면 나간 것이다 */
const offeredOnce = (r: ClientOpsRecord): boolean =>
  r.activity.some((a) => a.text.startsWith('제안 저장 — ') && offerSent(a.text.slice('제안 저장 — '.length).split(' · ')[0])) || (r.sales?.meetings ?? []).some((m) => m.round >= 2)
/** 업무 일기에서 — 제안을 드렸는지(반응 확인 할 일이 생긴 곳 · 제안서 한 장은 저장된 상태가 늘 '제안서 작성' 이라 그것만 보면 '제안 전' 이 된다) */
type Seen = ReadonlyMap<string, { met: boolean; first: string; offered: boolean }>
const offered = (r: ClientOpsRecord, seen: Seen): boolean => isSigned(r) || !!offerOutOn(r) || stageReached(r, 'closing') || offeredOnce(r) || !!seen.get(r.id)?.offered
/** 만났나 — 단계 · 미팅 기록 · 업무 일기(방문 · 미팅). 전화로만 계약한 곳도 이야기는 오간 곳이다 */
const met = (r: ClientOpsRecord, journal: Seen): boolean => offered(r, journal) || stageReached(r, 'm1done') || !!journal.get(r.id)?.met
const sourceOf = (r: ClientOpsRecord): string => (r.sales?.source === LINK_SOURCE && r.sales.postCode ? '내 글 · 상담 링크' : r.sales?.source || '모름')
const median = (list: number[]): number | null => (list.length ? [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)] : null)

/** 기간마다 한 장 — span 은 말로 짚은 기간('12월 · 지난 분기' — 그때 온 분들이 지금 어디까지 갔는지) */
export function salesLook(records: readonly ClientOpsRecord[], journal: readonly JournalEntry[], key: LookKey, today: string, span?: { from: string; to: string; label: string }): SalesLook {
  const from = span?.from ?? lookFrom(key, today)
  const until = span && span.to < today ? span.to : today
  const touch: Seen = (() => {
    const out = new Map([...journalTouchDays(journal, today)].map(([id, x]) => [id, { ...x, offered: false }]))
    for (const j of journal) {
      if (!j.clientId || j.serviceKey !== OFFER_FOLLOW_KEY) continue
      out.set(j.clientId, { ...(out.get(j.clientId) ?? { first: '', met: false }), offered: true })
    }
    return out
  })()
  const list: { r: ClientOpsRecord; on: string }[] = []
  let skipped = 0
  for (const r of records) {
    const on = cameOn(r)
    const made = dayOf(r.createdAt)
    if (!on) {
      if (made >= from && made <= until && !r.activity.some((a) => GATHERED.test(a.text))) skipped += 1
    } else if (on >= from && on <= until) list.push({ r, on })
  }
  const all = list.map((x) => x.r)
  const signed = all.filter(isSigned)
  const stopOf = (r: ClientOpsRecord): 'hold' | 'lost' | '' => (isSigned(r) ? '' : salesStageOf(r) === 'hold' && !r.archivedAt ? 'hold' : salesStageOf(r) === 'lost' || r.archivedAt ? 'lost' : '')
  const stopped = all.filter((r) => stopOf(r)).sort((a, b) => (b.sales?.movedAt ?? '').localeCompare(a.sales?.movedAt ?? ''))
  const amountOf = (r: ClientOpsRecord): number => moneyPlanOf(r, today).contract

  const bySource = new Map<string, LookSource>()
  for (const r of all) {
    const name = sourceOf(r)
    const row = bySource.get(name) ?? { name, came: 0, signed: 0, amount: 0 }
    row.came += 1
    if (isSigned(r)) {
      row.signed += 1
      row.amount += amountOf(r)
    }
    bySource.set(name, row)
  }
  const stopAt = (r: ClientOpsRecord): LookStop => (offered(r, touch) ? 'offer' : met(r, touch) ? 'met' : 'before')
  const stops = STOP_AT.map((s) => ({ ...s, list: stopped.filter((r) => stopAt(r) === s.key) }))
  const whys = STOP_WHY.map((w) => ({ key: w.key, label: w.short, list: stopped.filter((r) => freshStop(r)?.picks.includes(w.key)) }))
    .filter((w) => w.list.length > 0)
    .sort((a, b) => b.list.length - a.list.length)

  // 상담 신청한 분께 첫 연락까지 — 첫 인사를 보냈거나 업무 일기에 적힌 첫 연락
  const applied = list.filter(({ r }) => appliedFirst(r))
  const firsts = applied
    .map(({ r, on }) => {
      // 첫 인사 · 다시 연락을 보냄 · 미팅 기록 · 이야기하고 단계를 옮김 · 업체 기록에 남은 연락 · 업무 일기 — 가장 이른 것
      const sent = Object.entries(r.notices ?? {}).filter(([k]) => k.startsWith('hello:') || k.startsWith('again:')).map(([, at]) => dayOf(at))
      // 걸었는데 안 받으신 것도 연락한 것이다(업무 일기에 적은 것과 같게) · 제안을 드렸으면 그날
      const tried = r.activity.filter((a) => a.text.startsWith(MISS_CALL_LOG)).map((a) => dayOf(a.at))
      const day = [...sent, ...tried, offerOutOn(r), ...talkDays(r), ...(isSigned(r) ? [dayOf(r.contract.signedAt)] : []), touch.get(r.id)?.first ?? ''].filter((d) => d >= on).sort()[0]
      return day ? { record: r, days: between(on, day) } : null
    })
    .filter((x): x is { record: ClientOpsRecord; days: number } => !!x)
  const slow = [...firsts].sort((a, b) => b.days - a.days)[0]
  const days = median(
    list.flatMap(({ r, on }) => {
      const day = dayOf(r.contract.signedAt) || dayOf(r.sales?.history.find((h) => h.to === 'contracted')?.at)
      return isSigned(r) && day >= on ? [between(on, day)] : []
    }),
  )
  // 고른 까닭 없이 글만 적은 곳도 사라지지 않게
  const noted = stopped.filter((r) => freshStop(r)?.picks.length === 0)
  // 오늘 들어온 신청은 아직 늦은 것이 아니다
  const none = applied.filter(({ r, on }) => on < today && !firsts.some((f) => f.record.id === r.id)).length
  const out: SalesLook = {
    key,
    say: span ? `${span.label}에` : (LOOK_PERIODS.find((p) => p.key === key)?.say ?? ''),
    from,
    came: all.length,
    met: all.filter((r) => met(r, touch)).length,
    offered: all.filter((r) => offered(r, touch)).length,
    signed: signed.length,
    amount: signed.reduce((n, r) => n + amountOf(r), 0),
    going: all.length - signed.length - stopped.length,
    hold: stopped.filter((r) => stopOf(r) === 'hold').length,
    lost: stopped.filter((r) => stopOf(r) === 'lost').length,
    sources: [...bySource.values()].sort((a, b) => b.signed - a.signed || b.came - a.came || a.name.localeCompare(b.name, 'ko')),
    stops,
    whys: noted.length ? [...whys, { key: 'note' as const, label: '그 밖(적어 둔 글)', list: noted }] : whys,
    blank: stopped.filter((r) => !r.archivedAt && !freshStop(r)),
    first: firsts.length + none ? { n: firsts.length + none, none, sameDay: firsts.filter((f) => f.days === 0).length, slow: slow && slow.days >= 2 ? slow : null } : null,
    days,
    skipped,
    tip: null,
  }
  return { ...out, tip: tipOf(out) }
}

/** 가장 많이 멈춘 자리에 맞는 화면 하나 — 두 곳이 넘고 다른 자리보다 많을 때만(한 곳을 보고 버릇이라고 하지 않는다) */
function tipOf(l: SalesLook): SalesLook['tip'] {
  const top = [...l.stops].sort((a, b) => b.list.length - a.list.length)
  if (top[0].list.length < 2 || top[0].list.length === top[1].list.length) return null
  if (top[0].key === 'before') return { text: '만나기 전에 멈춘 곳이 가장 많아요. 새로 온 분께는 그날 첫 인사부터 보내 보세요.', to: '/?notices=1', cta: '오늘 보낼 안내' }
  if (top[0].key === 'met') return { text: '만난 뒤 제안 전에 멈춘 곳이 가장 많아요. 이야기하고 다음이 비어 있는 곳부터 챙겨 보세요.', to: '/journal/week', cta: '다음이 빈 곳 보기' }
  return { text: '제안한 뒤에 멈춘 곳이 가장 많아요. 제안하고 조용한 곳에 먼저 여쭤 보세요.', to: '/sales/board?again=1', cta: '다시 연락할 곳' }
}

const manWon = (n: number): string => (n >= 100_000_000 ? `${(n / 100_000_000).toFixed(1).replace(/\.0$/, '')}억원` : `${Math.round(n / 10_000).toLocaleString('ko-KR')}만원`)

/** 맨 위 한 줄 — 화면 · 말로 물은 답이 같은 글 */
export function lookTitle(l: SalesLook): string {
  const { say } = l
  if (!l.came) return `${say} 새로 온 곳이 없어요`
  return `${say} 새로 온 ${l.came}곳 가운데 ${l.signed ? `${l.signed}곳이 계약했어요` : '아직 계약한 곳은 없어요'}`
}
/** '소개 — 4곳 가운데 2곳 계약 · 600만원' */
export const sourceLine = (s: LookSource): string => `${s.came}곳${s.signed ? ` 가운데 ${s.signed}곳 계약${s.amount ? ` · ${manWon(s.amount)}` : ''}` : ''}`
